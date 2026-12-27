pub mod antigravity;
pub mod claude_code;
pub mod claude_desktop;
pub mod codex_cli;
pub mod gemini_cli;

use std::collections::{BTreeMap, HashMap, HashSet};
use chrono::{DateTime, Duration, Local, TimeZone, Utc};

use crate::models::{
    AgentKind, AgentSpend, AgentSummary, ModelUsage, ProjectStats, SessionRecord, SessionSummary,
    TokenBreakdown, UsageSnapshot, UsageTotals,
};
use crate::parsers::claude_desktop::DesktopTracker;
use crate::settings::AppSettings;

/// Maximum gap between two consecutive events within a session that counts as active work.
pub const MAX_ACTIVE_GAP_SECS: i64 = 300; // 5 minutes

/// Window to merge overlapping multi-agent work on the same project into a single work session.
const SESSION_CLUSTER_GAP_SECS: i64 = 1800; // 30 minutes

const ALL_AGENTS: [AgentKind; 6] = [
    AgentKind::ClaudeCode,
    AgentKind::Antigravity,
    AgentKind::ClaudeDesktop,
    AgentKind::CodexCli,
    AgentKind::GeminiCli,
    AgentKind::Cursor,
];

pub fn period_cutoff(period: &str) -> Option<DateTime<Utc>> {
    let now_local = Local::now();
    match period {
        "today" => {
            let start_of_day = now_local.date_naive().and_hms_opt(0, 0, 0)?;
            let local_dt = Local.from_local_datetime(&start_of_day).earliest()?;
            Some(local_dt.with_timezone(&Utc))
        }
        "7d" => Some(Utc::now() - Duration::days(7)),
        "30d" => Some(Utc::now() - Duration::days(30)),
        _ => None,
    }
}

pub fn compute_active_seconds(timestamps: &mut Vec<DateTime<Utc>>) -> u64 {
    if timestamps.is_empty() {
        return 0;
    }
    timestamps.sort_unstable();
    if timestamps.len() == 1 {
        return 20;
    }
    let mut total: i64 = 0;
    for pair in timestamps.windows(2) {
        let delta = (pair[1] - pair[0]).num_seconds();
        if delta > 0 {
            total += delta.min(MAX_ACTIVE_GAP_SECS);
        }
    }
    total.max(15) as u64
}

pub fn project_name_from_path(raw: &str) -> String {
    let trimmed = raw.trim().trim_end_matches(['\\', '/']);
    if trimmed.is_empty() {
        return "Geral".to_string();
    }
    let normalized = trimmed.replace('/', "\\");
    let parts: Vec<&str> = normalized.split('\\').filter(|s| !s.is_empty()).collect();
    if parts.is_empty() {
        return "Geral".to_string();
    }
    let last = *parts.last().unwrap();
    if parts.len() <= 3 && parts.first().map(|s| s.ends_with(':')).unwrap_or(false) {
        if parts
            .get(1)
            .map(|s| s.eq_ignore_ascii_case("Users"))
            .unwrap_or(false)
            && parts.len() == 3
        {
            return format!("Home ({})", last);
        }
    }
    last.to_string()
}

pub fn build_usage_snapshot(
    period: &str,
    tracker: &DesktopTracker,
    settings: &AppSettings,
) -> UsageSnapshot {
    let cutoff = period_cutoff(period);
    let mut records: Vec<SessionRecord> = Vec::new();

    if settings.is_enabled(AgentKind::ClaudeCode) {
        if let Some(path) = settings.resolved_path(AgentKind::ClaudeCode) {
            records.extend(claude_code::collect(&path, cutoff));
        }
    }
    if settings.is_enabled(AgentKind::Antigravity) {
        if let Some(path) = settings.resolved_path(AgentKind::Antigravity) {
            records.extend(antigravity::collect(&path, cutoff));
        }
    }
    if settings.is_enabled(AgentKind::CodexCli) {
        if let Some(path) = settings.resolved_path(AgentKind::CodexCli) {
            records.extend(codex_cli::collect(&path, cutoff));
        }
    }
    if settings.is_enabled(AgentKind::GeminiCli) {
        if let Some(path) = settings.resolved_path(AgentKind::GeminiCli) {
            records.extend(gemini_cli::collect(&path, cutoff));
        }
    }

    let mut extra_window_sessions: HashMap<AgentKind, u64> = HashMap::new();
    for win_agent in [AgentKind::ClaudeDesktop, AgentKind::Cursor] {
        if settings.is_enabled(win_agent) {
            let bundle = tracker.collect_record_for(win_agent, period);
            if bundle.active_seconds > 0 || bundle.sessions > 0 {
                extra_window_sessions.insert(win_agent, bundle.sessions);
                records.push(bundle.record);
            }
        }
    }

    let active_window_agent = tracker
        .current_foreground_agent()
        .filter(|a| settings.is_enabled(*a));

    // Aggregate per agent
    let mut agent_map: HashMap<AgentKind, AgentSummary> = HashMap::new();
    for kind in ALL_AGENTS {
        agent_map.insert(
            kind,
            AgentSummary {
                agent: kind,
                label: kind.label().to_string(),
                tracking_mode: kind.tracking_mode().to_string(),
                enabled: settings.is_enabled(kind),
                tokens: TokenBreakdown::default(),
                estimated_cost_usd: 0.0,
                active_seconds: 0,
                sessions: 0,
                is_live: active_window_agent == Some(kind),
            },
        );
    }

    // Build session list (clusters overlapping same-project work across agents)
    let sessions = build_session_summaries(&records);

    // Aggregate per project
    struct AgentAcc {
        tokens: TokenBreakdown,
        cost_usd: f64,
        active_seconds: u64,
        sessions: u64,
        models: BTreeMap<String, ModelUsage>,
    }

    struct ProjectAcc {
        name: String,
        path: Option<String>,
        agents: HashSet<AgentKind>,
        per_agent: HashMap<AgentKind, AgentAcc>,
        tokens: TokenBreakdown,
        cost_usd: f64,
        active_seconds: u64,
        sessions: u64,
        last_active: Option<DateTime<Utc>>,
        models: BTreeMap<(String, AgentKind), ModelUsage>,
    }

    let mut project_map: HashMap<String, ProjectAcc> = HashMap::new();

    for rec in &records {
        if let Some(a) = agent_map.get_mut(&rec.agent) {
            a.active_seconds = a.active_seconds.saturating_add(rec.active_seconds);
            a.sessions = a.sessions.saturating_add(1);
            for call in &rec.model_calls {
                a.tokens.add(&call.tokens);
                a.estimated_cost_usd += call.cost_usd;
            }
        }

        let key = rec.project_name.to_lowercase();
        let entry = project_map.entry(key).or_insert_with(|| ProjectAcc {
            name: rec.project_name.clone(),
            path: rec.project_path.clone(),
            agents: HashSet::new(),
            per_agent: HashMap::new(),
            tokens: TokenBreakdown::default(),
            cost_usd: 0.0,
            active_seconds: 0,
            sessions: 0,
            last_active: None,
            models: BTreeMap::new(),
        });

        if entry.path.is_none() && rec.project_path.is_some() {
            entry.path = rec.project_path.clone();
        }
        entry.agents.insert(rec.agent);
        entry.active_seconds = entry.active_seconds.saturating_add(rec.active_seconds);
        entry.sessions = entry.sessions.saturating_add(1);

        if let Some(ts) = rec.last_active {
            entry.last_active = Some(match entry.last_active {
                Some(prev) if prev > ts => prev,
                _ => ts,
            });
        }

        let pa = entry.per_agent.entry(rec.agent).or_insert_with(|| AgentAcc {
            tokens: TokenBreakdown::default(),
            cost_usd: 0.0,
            active_seconds: 0,
            sessions: 0,
            models: BTreeMap::new(),
        });
        pa.active_seconds = pa.active_seconds.saturating_add(rec.active_seconds);
        pa.sessions = pa.sessions.saturating_add(1);

        for call in &rec.model_calls {
            entry.tokens.add(&call.tokens);
            entry.cost_usd += call.cost_usd;

            pa.tokens.add(&call.tokens);
            pa.cost_usd += call.cost_usd;

            let mentry = entry
                .models
                .entry((call.model.clone(), rec.agent))
                .or_insert_with(|| ModelUsage {
                    model: call.model.clone(),
                    agent: rec.agent,
                    tokens: TokenBreakdown::default(),
                    estimated_cost_usd: 0.0,
                    calls: 0,
                });
            mentry.tokens.add(&call.tokens);
            mentry.estimated_cost_usd += call.cost_usd;
            mentry.calls += 1;

            let pa_m = pa
                .models
                .entry(call.model.clone())
                .or_insert_with(|| ModelUsage {
                    model: call.model.clone(),
                    agent: rec.agent,
                    tokens: TokenBreakdown::default(),
                    estimated_cost_usd: 0.0,
                    calls: 0,
                });
            pa_m.tokens.add(&call.tokens);
            pa_m.estimated_cost_usd += call.cost_usd;
            pa_m.calls += 1;
        }
    }

    for (win_agent, sess_count) in extra_window_sessions {
        if let Some(a) = agent_map.get_mut(&win_agent) {
            if sess_count > a.sessions {
                a.sessions = sess_count;
            }
        }
    }

    let mut projects: Vec<ProjectStats> = project_map
        .into_iter()
        .map(|(id, acc)| {
            let mut agents: Vec<AgentKind> = acc.agents.into_iter().collect();
            agents.sort();

            let mut agent_breakdown: Vec<AgentSpend> = acc
                .per_agent
                .into_iter()
                .map(|(agent, pa)| {
                    let share_pct = compute_share_pct(
                        pa.cost_usd,
                        acc.cost_usd,
                        pa.tokens.total,
                        acc.tokens.total,
                        pa.active_seconds,
                        acc.active_seconds,
                    );
                    let mut mlist: Vec<ModelUsage> = pa.models.into_values().collect();
                    mlist.sort_by(|a, b| b.tokens.total.cmp(&a.tokens.total));
                    AgentSpend {
                        agent,
                        label: agent.label().to_string(),
                        tracking_mode: agent.tracking_mode().to_string(),
                        tokens: pa.tokens,
                        estimated_cost_usd: pa.cost_usd,
                        active_seconds: pa.active_seconds,
                        sessions: pa.sessions,
                        share_pct,
                        models: mlist,
                    }
                })
                .collect();
            agent_breakdown.sort_by(|a, b| {
                b.estimated_cost_usd
                    .partial_cmp(&a.estimated_cost_usd)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| b.tokens.total.cmp(&a.tokens.total))
            });

            let mut models: Vec<ModelUsage> = acc.models.into_values().collect();
            models.sort_by(|a, b| b.tokens.total.cmp(&a.tokens.total));

            ProjectStats {
                id,
                name: acc.name,
                path: acc.path,
                agents,
                agent_breakdown,
                tokens: acc.tokens,
                estimated_cost_usd: acc.cost_usd,
                active_seconds: acc.active_seconds,
                sessions: acc.sessions,
                last_active: acc.last_active.map(|d| d.to_rfc3339()),
                models,
            }
        })
        .collect();

    projects.sort_by(|a, b| {
        b.tokens
            .total
            .cmp(&a.tokens.total)
            .then_with(|| b.active_seconds.cmp(&a.active_seconds))
    });

    let ordered_agents: Vec<AgentSummary> = ALL_AGENTS
        .into_iter()
        .filter_map(|k| agent_map.remove(&k))
        .collect();

    let mut total_tokens = TokenBreakdown::default();
    let mut total_cost = 0.0;
    let mut total_seconds = 0u64;
    let mut total_sessions = 0u64;

    for a in &ordered_agents {
        if !a.enabled {
            continue;
        }
        total_tokens.add(&a.tokens);
        total_cost += a.estimated_cost_usd;
        total_seconds = total_seconds.saturating_add(a.active_seconds);
        total_sessions = total_sessions.saturating_add(a.sessions);
    }

    UsageSnapshot {
        period: period.to_string(),
        generated_at: Utc::now().to_rfc3339(),
        totals: UsageTotals {
            tokens: total_tokens,
            estimated_cost_usd: total_cost,
            active_seconds: total_seconds,
            sessions: total_sessions,
            project_count: projects.len(),
        },
        agents: ordered_agents,
        projects,
        sessions,
        active_window_agent,
    }
}

fn compute_share_pct(
    part_cost: f64,
    total_cost: f64,
    part_tokens: u64,
    total_tokens: u64,
    part_secs: u64,
    total_secs: u64,
) -> f64 {
    if total_cost > 0.0001 {
        ((part_cost / total_cost) * 100.0).clamp(0.0, 100.0)
    } else if total_tokens > 0 {
        ((part_tokens as f64 / total_tokens as f64) * 100.0).clamp(0.0, 100.0)
    } else if total_secs > 0 {
        ((part_secs as f64 / total_secs as f64) * 100.0).clamp(0.0, 100.0)
    } else {
        0.0
    }
}

/// Clusters session records on the same project that overlap within 30 minutes
/// so multi-agent work sessions show exact spend per agent when inspected.
fn build_session_summaries(records: &[SessionRecord]) -> Vec<SessionSummary> {
    let mut sorted: Vec<&SessionRecord> = records.iter().collect();
    sorted.sort_by(|a, b| {
        a.project_name
            .to_lowercase()
            .cmp(&b.project_name.to_lowercase())
            .then_with(|| a.started_at.cmp(&b.started_at))
    });

    struct Cluster<'a> {
        project_key: String,
        project_name: String,
        project_path: Option<String>,
        started_at: Option<DateTime<Utc>>,
        last_active: Option<DateTime<Utc>>,
        records: Vec<&'a SessionRecord>,
    }

    let mut clusters: Vec<Cluster> = Vec::new();

    for rec in sorted {
        let pkey = rec.project_name.to_lowercase();
        let can_merge = if let Some(last) = clusters.last() {
            if last.project_key == pkey {
                match (last.last_active, rec.started_at.or(rec.last_active)) {
                    (Some(prev_end), Some(cur_start)) => {
                        (cur_start - prev_end).num_seconds() <= SESSION_CLUSTER_GAP_SECS
                    }
                    _ => false,
                }
            } else {
                false
            }
        } else {
            false
        };

        if can_merge {
            let last = clusters.last_mut().unwrap();
            if last.project_path.is_none() && rec.project_path.is_some() {
                last.project_path = rec.project_path.clone();
            }
            if let Some(s) = rec.started_at {
                last.started_at = Some(match last.started_at {
                    Some(prev) if prev < s => prev,
                    _ => s,
                });
            }
            if let Some(e) = rec.last_active {
                last.last_active = Some(match last.last_active {
                    Some(prev) if prev > e => prev,
                    _ => e,
                });
            }
            last.records.push(rec);
        } else {
            clusters.push(Cluster {
                project_key: pkey,
                project_name: rec.project_name.clone(),
                project_path: rec.project_path.clone(),
                started_at: rec.started_at,
                last_active: rec.last_active,
                records: vec![rec],
            });
        }
    }

    let mut summaries: Vec<SessionSummary> = clusters
        .into_iter()
        .enumerate()
        .map(|(idx, c)| {
            let mut total_tokens = TokenBreakdown::default();
            let mut total_cost = 0.0;
            let mut total_secs = 0u64;

            struct SAcc {
                tokens: TokenBreakdown,
                cost_usd: f64,
                active_seconds: u64,
                sessions: u64,
                models: BTreeMap<String, ModelUsage>,
            }
            let mut per_agent: HashMap<AgentKind, SAcc> = HashMap::new();

            for rec in &c.records {
                total_secs = total_secs.saturating_add(rec.active_seconds);
                let pa = per_agent.entry(rec.agent).or_insert_with(|| SAcc {
                    tokens: TokenBreakdown::default(),
                    cost_usd: 0.0,
                    active_seconds: 0,
                    sessions: 0,
                    models: BTreeMap::new(),
                });
                pa.active_seconds = pa.active_seconds.saturating_add(rec.active_seconds);
                pa.sessions += 1;

                for call in &rec.model_calls {
                    total_tokens.add(&call.tokens);
                    total_cost += call.cost_usd;
                    pa.tokens.add(&call.tokens);
                    pa.cost_usd += call.cost_usd;

                    let m = pa
                        .models
                        .entry(call.model.clone())
                        .or_insert_with(|| ModelUsage {
                            model: call.model.clone(),
                            agent: rec.agent,
                            tokens: TokenBreakdown::default(),
                            estimated_cost_usd: 0.0,
                            calls: 0,
                        });
                    m.tokens.add(&call.tokens);
                    m.estimated_cost_usd += call.cost_usd;
                    m.calls += 1;
                }
            }

            let mut agents: Vec<AgentSpend> = per_agent
                .into_iter()
                .map(|(agent, pa)| {
                    let share_pct = compute_share_pct(
                        pa.cost_usd,
                        total_cost,
                        pa.tokens.total,
                        total_tokens.total,
                        pa.active_seconds,
                        total_secs,
                    );
                    let mut mlist: Vec<ModelUsage> = pa.models.into_values().collect();
                    mlist.sort_by(|a, b| b.tokens.total.cmp(&a.tokens.total));
                    AgentSpend {
                        agent,
                        label: agent.label().to_string(),
                        tracking_mode: agent.tracking_mode().to_string(),
                        tokens: pa.tokens,
                        estimated_cost_usd: pa.cost_usd,
                        active_seconds: pa.active_seconds,
                        sessions: pa.sessions,
                        share_pct,
                        models: mlist,
                    }
                })
                .collect();

            agents.sort_by(|a, b| {
                b.estimated_cost_usd
                    .partial_cmp(&a.estimated_cost_usd)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| b.tokens.total.cmp(&a.tokens.total))
            });

            let first_id = c
                .records
                .first()
                .map(|r| r.session_id.as_str())
                .unwrap_or("sess");

            SessionSummary {
                id: format!("{}-{}", first_id, idx),
                project_id: c.project_key,
                project_name: c.project_name,
                project_path: c.project_path,
                started_at: c.started_at.map(|d| d.to_rfc3339()),
                last_active: c.last_active.map(|d| d.to_rfc3339()),
                active_seconds: total_secs,
                tokens: total_tokens,
                estimated_cost_usd: total_cost,
                agents,
            }
        })
        .collect();

    // Most recent sessions first
    summaries.sort_by(|a, b| b.last_active.cmp(&a.last_active));
    summaries
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_real_local_logs_without_panicking() {
        let tracker = DesktopTracker::new();
        let settings = AppSettings::default();
        let snap = build_usage_snapshot("all", &tracker, &settings);
        println!(
            "ALL SNAPSHOT => tokens: {}, cost: ${:.2}, secs: {}, projects: {}, sessions: {}",
            snap.totals.tokens.total,
            snap.totals.estimated_cost_usd,
            snap.totals.active_seconds,
            snap.totals.project_count,
            snap.sessions.len()
        );
        for a in &snap.agents {
            println!(
                "  Agent {:14} => tokens: {:>10}, cost: ${:>6.2}, secs: {:>6}, sessions: {}",
                a.label, a.tokens.total, a.estimated_cost_usd, a.active_seconds, a.sessions
            );
        }
        assert_eq!(snap.agents.len(), 6);
    }
}
