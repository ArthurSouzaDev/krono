use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use chrono::{DateTime, Utc};
use serde_json::Value;
use walkdir::WalkDir;

use crate::models::{AgentKind, ModelCall, SessionRecord, TokenBreakdown};
use crate::parsers::{compute_active_seconds, project_name_from_path};
use crate::pricing::estimate_cost_usd;

/// Scans `~/.claude/projects/**/*.jsonl` for Claude Code sessions.
pub fn collect(cutoff: Option<DateTime<Utc>>) -> Vec<SessionRecord> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    let projects_dir = home.join(".claude").join("projects");
    if !projects_dir.exists() {
        return Vec::new();
    }

    let mut results = Vec::new();

    for entry in WalkDir::new(&projects_dir)
        .max_depth(3)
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

        // Fast skip using file modified time when period filter is active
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

        if let Some(rec) = parse_session_file(path, cutoff) {
            results.push(rec);
        }
    }

    results
}

fn parse_session_file(path: &Path, cutoff: Option<DateTime<Utc>>) -> Option<SessionRecord> {
    let file = File::open(path).ok()?;
    let reader = BufReader::new(file);

    let mut session_id = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown")
        .to_string();
    let mut cwd: Option<String> = None;
    let mut timestamps: Vec<DateTime<Utc>> = Vec::new();

    // Deduplicate streaming assistant events by message.id (keeping highest token count).
    struct MsgUsage {
        model: String,
        tokens: TokenBreakdown,
    }
    let mut dedup_messages: HashMap<String, MsgUsage> = HashMap::new();
    let mut fallback_counter: u64 = 0;

    for line in reader.lines().map_while(Result::ok) {
        if line.trim().is_empty() {
            continue;
        }
        let Ok(val) = serde_json::from_str::<Value>(&line) else {
            continue;
        };

        if cwd.is_none() {
            if let Some(c) = val.get("cwd").and_then(|v| v.as_str()) {
                if !c.is_empty() {
                    cwd = Some(c.to_string());
                }
            }
        }
        if let Some(sid) = val.get("sessionId").and_then(|v| v.as_str()) {
            if !sid.is_empty() {
                session_id = sid.to_string();
            }
        }

        let ts = val
            .get("timestamp")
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

        if val.get("type").and_then(|v| v.as_str()) != Some("assistant") {
            continue;
        }

        let Some(msg) = val.get("message") else {
            continue;
        };
        let Some(usage) = msg.get("usage") else {
            continue;
        };

        let input = usage
            .get("input_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let output = usage
            .get("output_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let cache_read = usage
            .get("cache_read_input_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let cache_write = usage
            .get("cache_creation_input_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);

        let tokens = TokenBreakdown::from_parts(input, output, cache_read, cache_write);
        if tokens.total == 0 {
            continue;
        }

        let model = msg
            .get("model")
            .and_then(|v| v.as_str())
            .unwrap_or("claude-unknown")
            .to_string();

        let msg_key = msg
            .get("id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| {
                val.get("requestId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
            })
            .unwrap_or_else(|| {
                fallback_counter += 1;
                format!("msg-{}", fallback_counter)
            });

        dedup_messages
            .entry(msg_key)
            .and_modify(|existing| {
                if tokens.total >= existing.tokens.total {
                    existing.tokens = tokens.clone();
                    existing.model = model.clone();
                }
            })
            .or_insert(MsgUsage { model, tokens });
    }

    if dedup_messages.is_empty() && timestamps.is_empty() {
        return None;
    }

    let active_seconds = compute_active_seconds(&mut timestamps);
    let last_active = timestamps.last().copied();

    let project_name = match &cwd {
        Some(c) => project_name_from_path(c),
        None => infer_name_from_claude_folder(path),
    };

    let model_calls: Vec<ModelCall> = dedup_messages
        .into_values()
        .map(|m| {
            let cost_usd = estimate_cost_usd(&m.model, &m.tokens);
            ModelCall {
                model: m.model,
                tokens: m.tokens,
                cost_usd,
            }
        })
        .collect();

    Some(SessionRecord {
        agent: AgentKind::ClaudeCode,
        session_id,
        project_name,
        project_path: cwd,
        active_seconds,
        last_active,
        model_calls,
    })
}

fn infer_name_from_claude_folder(path: &Path) -> String {
    path.parent()
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .map(|folder| {
            // Claude encodes paths like `C--Users-Artzin-Documents-GitHub-krono`
            if let Some(pos) = folder.rfind("-GitHub-") {
                return folder[pos + 8..].to_string();
            }
            if let Some(pos) = folder.rfind("-workspaces-") {
                return folder[pos + 12..].to_string();
            }
            folder.to_string()
        })
        .unwrap_or_else(|| "Claude Code".to_string())
}
