use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use chrono::{DateTime, Utc};
use serde_json::Value;
use walkdir::WalkDir;

use crate::models::{AgentKind, ModelCall, SessionRecord, TokenBreakdown};
use crate::parsers::{compute_active_seconds, project_name_from_path};
use crate::pricing::estimate_cost_usd;

/// Scans `~/.codex` (especially `sessions/**/*.jsonl`) for OpenAI Codex CLI sessions.
pub fn collect(root: &Path, cutoff: Option<DateTime<Utc>>) -> Vec<SessionRecord> {
    if !root.exists() {
        return Vec::new();
    }

    let search_dir = if root.join("sessions").exists() {
        root.join("sessions")
    } else {
        root.to_path_buf()
    };

    let mut results = Vec::new();

    for entry in WalkDir::new(&search_dir)
        .max_depth(5)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if path.extension().and_then(|s| s.to_str()) != Some("jsonl") {
            continue;
        }

        if let Some(cut) = cutoff {
            if let Ok(meta) = entry.metadata() {
                if let Ok(modified) = meta.modified() {
                    let mod_dt: DateTime<Utc> = modified.into();
                    if mod_dt < cut {
                        continue;
                    }
                }
            }
        }

        if let Some(rec) = parse_codex_file(path, cutoff) {
            results.push(rec);
        }
    }

    results
}

fn parse_codex_file(path: &Path, cutoff: Option<DateTime<Utc>>) -> Option<SessionRecord> {
    let file = File::open(path).ok()?;
    let reader = BufReader::new(file);

    let session_id = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("codex-session")
        .to_string();

    let mut cwd: Option<String> = None;
    let mut current_model = "codex".to_string();
    let mut timestamps: Vec<DateTime<Utc>> = Vec::new();
    let mut model_calls: Vec<ModelCall> = Vec::new();

    // Codex `total_token_usage` is cumulative per session; track previous to compute deltas.
    let mut prev_input: u64 = 0;
    let mut prev_output: u64 = 0;
    let mut prev_cached: u64 = 0;

    for line in reader.lines().map_while(Result::ok) {
        if line.trim().is_empty() {
            continue;
        }
        let Ok(val) = serde_json::from_str::<Value>(&line) else {
            continue;
        };

        let ts = val
            .get("timestamp")
            .and_then(|v| v.as_str())
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|dt| dt.with_timezone(&Utc));

        let payload = val.get("payload");

        if cwd.is_none() {
            if let Some(c) = payload
                .and_then(|p| p.get("cwd"))
                .and_then(|v| v.as_str())
                .or_else(|| val.get("cwd").and_then(|v| v.as_str()))
            {
                if !c.is_empty() {
                    cwd = Some(c.to_string());
                }
            }
        }

        if let Some(m) = payload
            .and_then(|p| p.get("model"))
            .and_then(|v| v.as_str())
            .or_else(|| val.get("model").and_then(|v| v.as_str()))
        {
            if !m.is_empty() {
                current_model = m.to_string();
            }
        }

        if let (Some(cut), Some(t)) = (cutoff, ts) {
            if t < cut {
                continue;
            }
        }

        if let Some(t) = ts {
            timestamps.push(t);
        }

        // Standard Codex token_count event
        if let Some(info) = payload.and_then(|p| p.get("info")) {
            if let Some(last) = info.get("last_token_usage") {
                let input = last.get("input_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
                let output = last.get("output_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
                let cached = last
                    .get("cached_input_tokens")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);
                let tokens = TokenBreakdown::from_parts(input.saturating_sub(cached), output, cached, 0);
                if tokens.total > 0 {
                    let cost_usd = estimate_cost_usd(&current_model, &tokens);
                    model_calls.push(ModelCall {
                        model: current_model.clone(),
                        tokens,
                        cost_usd,
                    });
                }
            } else if let Some(tot) = info.get("total_token_usage") {
                let input = tot.get("input_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
                let output = tot.get("output_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
                let cached = tot
                    .get("cached_input_tokens")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);
                let d_in = input.saturating_sub(prev_input);
                let d_out = output.saturating_sub(prev_output);
                let d_cached = cached.saturating_sub(prev_cached);
                prev_input = prev_input.max(input);
                prev_output = prev_output.max(output);
                prev_cached = prev_cached.max(cached);

                let tokens = TokenBreakdown::from_parts(d_in.saturating_sub(d_cached), d_out, d_cached, 0);
                if tokens.total > 0 {
                    let cost_usd = estimate_cost_usd(&current_model, &tokens);
                    model_calls.push(ModelCall {
                        model: current_model.clone(),
                        tokens,
                        cost_usd,
                    });
                }
            }
        }
    }

    if model_calls.is_empty() && timestamps.is_empty() {
        return None;
    }

    let active_seconds = compute_active_seconds(&mut timestamps);
    let started_at = timestamps.first().copied();
    let last_active = timestamps.last().copied();

    let project_name = match &cwd {
        Some(c) => project_name_from_path(c),
        None => "Codex CLI".to_string(),
    };

    Some(SessionRecord {
        agent: AgentKind::CodexCli,
        session_id,
        project_name,
        project_path: cwd,
        active_seconds,
        started_at,
        last_active,
        model_calls,
    })
}
