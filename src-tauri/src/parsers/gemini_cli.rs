use std::fs;
use std::path::Path;

use chrono::{DateTime, Utc};
use serde_json::Value;
use walkdir::WalkDir;

use crate::models::{AgentKind, ModelCall, SessionRecord, TokenBreakdown};
use crate::parsers::compute_active_seconds;
use crate::pricing::estimate_cost_usd;

/// Scans `~/.gemini/tmp/**/chats/*.json` for Gemini CLI sessions.
pub fn collect(root: &Path, cutoff: Option<DateTime<Utc>>) -> Vec<SessionRecord> {
    if !root.exists() {
        return Vec::new();
    }

    let mut results = Vec::new();

    for entry in WalkDir::new(root)
        .max_depth(4)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        // Skip empty logs.json arrays; focus on chat session files or files with messages
        if path.file_name().and_then(|s| s.to_str()) == Some("logs.json") {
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

        if let Some(rec) = parse_gemini_session(path, root, cutoff) {
            results.push(rec);
        }
    }

    results
}

fn parse_gemini_session(
    path: &Path,
    root: &Path,
    cutoff: Option<DateTime<Utc>>,
) -> Option<SessionRecord> {
    let raw = fs::read_to_string(path).ok()?;
    let val = serde_json::from_str::<Value>(&raw).ok()?;
    let messages = val.get("messages").and_then(|v| v.as_array())?;

    let session_id = val
        .get("sessionId")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            path.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("gemini-session")
                .to_string()
        });

    let mut timestamps: Vec<DateTime<Utc>> = Vec::new();
    let mut model_calls: Vec<ModelCall> = Vec::new();

    for msg in messages {
        let ts = msg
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

        let Some(tok) = msg.get("tokens") else {
            continue;
        };

        let input = tok.get("input").and_then(|v| v.as_u64()).unwrap_or(0);
        let output = tok.get("output").and_then(|v| v.as_u64()).unwrap_or(0)
            + tok.get("thoughts").and_then(|v| v.as_u64()).unwrap_or(0);
        let cached = tok.get("cached").and_then(|v| v.as_u64()).unwrap_or(0);

        let tokens = TokenBreakdown::from_parts(input, output, cached, 0);
        if tokens.total == 0 {
            continue;
        }

        let model = msg
            .get("model")
            .and_then(|v| v.as_str())
            .unwrap_or("gemini-2.5-pro")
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
    let started_at = timestamps.first().copied();
    let last_active = timestamps.last().copied();

    // Infer project name from the folder directly under `~/.gemini/tmp/<project>/chats/...`
    let project_name = path
        .strip_prefix(root)
        .ok()
        .and_then(|rel| rel.components().next())
        .and_then(|c| c.as_os_str().to_str())
        .filter(|s| !s.is_empty() && *s != "chats")
        .map(|s| s.to_string())
        .unwrap_or_else(|| "Gemini CLI".to_string());

    Some(SessionRecord {
        agent: AgentKind::GeminiCli,
        session_id,
        project_name,
        project_path: None,
        active_seconds,
        started_at,
        last_active,
        model_calls,
    })
}
