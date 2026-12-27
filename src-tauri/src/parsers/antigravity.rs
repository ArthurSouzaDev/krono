use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use chrono::{DateTime, Utc};
use serde_json::Value;

use crate::models::{AgentKind, ModelCall, SessionRecord, TokenBreakdown};
use crate::parsers::{compute_active_seconds, project_name_from_path};
use crate::pricing::estimate_cost_usd;

/// Scans `~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/transcript.jsonl`.
pub fn collect(cutoff: Option<DateTime<Utc>>) -> Vec<SessionRecord> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    let brain_dir = home.join(".gemini").join("antigravity").join("brain");
    if !brain_dir.exists() {
        return Vec::new();
    }

    let Ok(entries) = std::fs::read_dir(&brain_dir) else {
        return Vec::new();
    };

    let mut results = Vec::new();

    for entry in entries.flatten() {
        let dir_path = entry.path();
        if !dir_path.is_dir() {
            continue;
        }
        let transcript = dir_path
            .join(".system_generated")
            .join("logs")
            .join("transcript.jsonl");
        if !transcript.exists() {
            continue;
        }

        // Fast skip using modified time
        if let Some(cut) = cutoff {
            if let Ok(meta) = std::fs::metadata(&transcript) {
                if let Ok(modified) = meta.modified() {
                    let mod_dt: DateTime<Utc> = modified.into();
                    if mod_dt < cut {
                        continue;
                    }
                }
            }
        }

        let session_id = entry.file_name().to_string_lossy().to_string();
        if let Some(rec) = parse_transcript(&transcript, &session_id, cutoff) {
            results.push(rec);
        }
    }

    results
}

fn parse_transcript(
    path: &Path,
    session_id: &str,
    cutoff: Option<DateTime<Utc>>,
) -> Option<SessionRecord> {
    let file = File::open(path).ok()?;
    let reader = BufReader::new(file);

    let mut timestamps: Vec<DateTime<Utc>> = Vec::new();
    let mut model_calls: Vec<ModelCall> = Vec::new();
    let mut detected_project: Option<(String, String)> = None;

    for line in reader.lines().map_while(Result::ok) {
        if line.trim().is_empty() {
            continue;
        }
        let Ok(val) = serde_json::from_str::<Value>(&line) else {
            continue;
        };

        // Try to infer workspace/project path from content when not yet found
        if detected_project.is_none() {
            if let Some(content) = val.get("content").and_then(|v| v.as_str()) {
                detected_project = infer_project_from_text(content);
            }
        }

        let ts = val
            .get("created_at")
            .and_then(|v| v.as_str())
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|dt| dt.with_timezone(&Utc));

        if let (Some(cut), Some(t)) = (cutoff, ts) {
            if t < cut {
                continue;
            }
        }

        if let Some(t) = ts {
            timestamps.push(t);
        }

        let input = val
            .get("input_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let output = val
            .get("output_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let cache_read = val
            .get("cache_read_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);

        let tokens = TokenBreakdown::from_parts(input, output, cache_read, 0);
        if tokens.total == 0 {
            continue;
        }

        let model = val
            .get("model")
            .and_then(|v| v.as_str())
            .unwrap_or("antigravity-model")
            .to_string();
        let cost_usd = estimate_cost_usd(&model, &tokens);

        model_calls.push(ModelCall {
            model,
            tokens,
            cost_usd,
        });
    }

    if model_calls.is_empty() && timestamps.is_empty() {
        return None;
    }

    let active_seconds = compute_active_seconds(&mut timestamps);
    let last_active = timestamps.last().copied();

    let (project_name, project_path) = match detected_project {
        Some((name, full)) => (name, Some(full)),
        None => ("Antigravity (Geral)".to_string(), None),
    };

    Some(SessionRecord {
        agent: AgentKind::Antigravity,
        session_id: session_id.to_string(),
        project_name,
        project_path,
        active_seconds,
        last_active,
        model_calls,
    })
}

/// Heuristically extracts a project directory name from paths referenced in Antigravity transcripts.
fn infer_project_from_text(text: &str) -> Option<(String, String)> {
    const MARKERS: [&str; 4] = [
        "Documents\\GitHub\\",
        "antigravity\\scratch\\",
        "orca\\workspaces\\",
        "Documents/GitHub/",
    ];

    for marker in MARKERS {
        if let Some(idx) = text.find(marker) {
            let after = &text[idx + marker.len()..];
            let seg: String = after
                .chars()
                .take_while(|c| {
                    !matches!(
                        c,
                        '\\' | '/' | '"' | '\'' | ' ' | '\n' | '\r' | ')' | ']' | ',' | ';'
                    )
                })
                .collect();
            if !seg.is_empty() && seg.len() <= 64 {
                let prefix_start = text[..idx].rfind([' ', '"', '\'', '\n', '(']).map(|i| i + 1).unwrap_or(0);
                let full_path = format!("{}{}{}", &text[prefix_start..idx], marker, seg);
                let clean = project_name_from_path(&seg);
                return Some((clean, full_path));
            }
        }
    }

    None
}
