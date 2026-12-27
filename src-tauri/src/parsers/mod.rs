pub mod antigravity;
pub mod claude_code;
pub mod claude_desktop;

use std::collections::{BTreeMap, HashMap, HashSet};
use chrono::{DateTime, Duration, Local, TimeZone, Utc};

use crate::models::{
    AgentKind, AgentSummary, ModelUsage, ProjectStats, SessionRecord, TokenBreakdown,
    UsageSnapshot, UsageTotals,
};
use crate::parsers::claude_desktop::DesktopTracker;

/// Maximum gap between two consecutive events within a session that counts as active work.
pub const MAX_ACTIVE_GAP_SECS: i64 = 300; // 5 minutes

/// Computes the start UTC timestamp for a period filter.
pub fn period_cutoff(period: &str) -> Option<DateTime<Utc>> {
    let now_local = Local::now();
    match period {
        "today" => {
            let start_of_day = now_local
                .date_naive()
                .and_hms_opt(0, 0, 0)?;
            let local_dt = Local.from_local_datetime(&start_of_day).earliest()?;
            Some(local_dt.with_timezone(&Utc))
        }
        "7d" => Some(Utc::now() - Duration::days(7)),
        "30d" => Some(Utc::now() - Duration::days(30)),
        _ => None, // "all"
    }
}

/// Calculates active seconds from sorted event timestamps, capping idle gaps.
pub fn compute_active_seconds(timestamps: &mut Vec<DateTime<Utc>>) -> u64 {
    if timestamps.is_empty() {
        return 0;
    }
    timestamps.sort_unstable();
    if timestamps.len() == 1 {
        // A single isolated interaction still represents ~20s of engagement.
        return 20;
    }
    let mut total: i64 = 0;
    for pair in timestamps.windows(2) {
        let delta = (pair[1] - pair[0]).num_seconds();
        if delta > 0 {
            total += delta.min(MAX_ACTIVE_GAP_SECS);
        }
    }
    // Minimum floor of 15s for any non-empty session with activity
    total.max(15) as u64
}

/// Normalizes a filesystem path into a readable project display name.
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
    // Avoid generic user home folder names when a user runs in their home directory
    if parts.len() <= 3 && parts.first().map(|s| s.ends_with(':')).unwrap_or(false) {
        if parts.get(1).map(|s| s.eq_ignore_ascii_case("Users")).unwrap_or(false) && parts.len() == 3 {
            return format!("Home ({})", last);
        }
    }
    last.to_string()
}

pub fn build_usage_snapshot(period: &str, tracker: &DesktopTracker) -> UsageSnapshot {
    let cutoff = period_cutoff(period);
    let mut records: Vec<SessionRecord> = Vec::new();

    records.extend(claude_code::collect(cutoff));
    records.extend(antigravity::collect(cutoff));

    let desktop_summary = tracker.collect_record(period);
    if desktop_summary.active_seconds > 0 || desktop_summary.sessions > 0 {
        records.push(desktop_summary.record);
    }

    let active_window_agent = tracker.current_foreground_agent();

    // Aggregate per agent
    let mut agent_map: HashMap<AgentKind, AgentSummary> = HashMap::new();
    for kind in [
        AgentKind::ClaudeCode,
        AgentKind::Antigravity,
        AgentKind::ClaudeDesktop,
    ] {
        agent_map.insert(
            kind,
            AgentSummary {
                agent: kind,
                label: kind.label().to_string(),
                tracking_mode: kind.tracking_mode().to_string(),
                tokens: TokenBreakdown::default(),
                estimated_cost_usd: 0.0,
                active_seconds: 0,
                sessions: 0,
                is_live: active_window_agent == Some(kind),
            },
        );
    }

    // Aggregate per project (keyed by lowercase normalized project name)
    struct ProjectAcc {
        name: String,
        path: Option<String>,
        agents: HashSet<AgentKind>,
        tokens: TokenBreakdown,
        cost_usd: f64,
        active_seconds: u64,
        sessions: u64,
        last_active: Option<DateTime<Utc>>,
        models: BTreeMap<(String, AgentKind), ModelUsage>,
    }

    let mut project_map: HashMap<String, ProjectAcc> = HashMap::new();

    for rec in records {
        // Update agent summary
        if let Some(a) = agent_map.get_mut(&rec.agent) {
            a.active_seconds = a.active_seconds.saturating_add(rec.active_seconds);
            a.sessions = a.sessions.saturating_add(1);
            for call in &rec.model_calls {
                a.tokens.add(&call.tokens);
                a.estimated_cost_usd += call.cost_usd;
            }
        }

        // Update project accumulator
        let key = rec.project_name.to_lowercase();
        let entry = project_map.entry(key).or_insert_with(|| ProjectAcc {
            name: rec.project_name.clone(),
            path: rec.project_path.clone(),
            agents: HashSet::new(),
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

        for call in rec.model_calls {
            entry.tokens.add(&call.tokens);
            entry.cost_usd += call.cost_usd;

            let mkey = (call.model.clone(), rec.agent);
            let mentry = entry.models.entry(mkey).or_insert_with(|| ModelUsage {
                model: call.model.clone(),
                agent: rec.agent,
                tokens: TokenBreakdown::default(),
                estimated_cost_usd: 0.0,
                calls: 0,
            });
            mentry.tokens.add(&call.tokens);
            mentry.estimated_cost_usd += call.cost_usd;
            mentry.calls += 1;
        }
    }

    // Also reflect historical sessions from Claude Desktop logs if live tracker has extra sessions
    if let Some(cd) = agent_map.get_mut(&AgentKind::ClaudeDesktop) {
        if desktop_summary.sessions > cd.sessions {
            cd.sessions = desktop_summary.sessions;
        }
    }

    let mut projects: Vec<ProjectStats> = project_map
        .into_iter()
        .map(|(id, acc)| {
            let mut agents: Vec<AgentKind> = acc.agents.into_iter().collect();
            agents.sort_by_key(|a| match a {
                AgentKind::ClaudeCode => 0,
                AgentKind::Antigravity => 1,
                AgentKind::ClaudeDesktop => 2,
            });
            let mut models: Vec<ModelUsage> = acc.models.into_values().collect();
            models.sort_by(|a, b| b.tokens.total.cmp(&a.tokens.total));

            ProjectStats {
                id,
                name: acc.name,
                path: acc.path,
                agents,
                tokens: acc.tokens,
                estimated_cost_usd: acc.cost_usd,
                active_seconds: acc.active_seconds,
                sessions: acc.sessions,
                last_active: acc.last_active.map(|d| d.to_rfc3339()),
                models,
            }
        })
        .collect();

    // Sort projects by total tokens desc, then active_seconds desc
    projects.sort_by(|a, b| {
        b.tokens
            .total
            .cmp(&a.tokens.total)
            .then_with(|| b.active_seconds.cmp(&a.active_seconds))
    });

    let ordered_agents = vec![
        agent_map.remove(&AgentKind::ClaudeCode).unwrap(),
        agent_map.remove(&AgentKind::Antigravity).unwrap(),
        agent_map.remove(&AgentKind::ClaudeDesktop).unwrap(),
    ];

    let mut total_tokens = TokenBreakdown::default();
    let mut total_cost = 0.0;
    let mut total_seconds = 0u64;
    let mut total_sessions = 0u64;

    for a in &ordered_agents {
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
        active_window_agent,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_real_local_logs_without_panicking() {
        let tracker = DesktopTracker::new();
        let snap = build_usage_snapshot("all", &tracker);
        println!(
            "ALL SNAPSHOT => tokens: {}, cost: ${:.2}, secs: {}, projects: {}",
            snap.totals.tokens.total,
            snap.totals.estimated_cost_usd,
            snap.totals.active_seconds,
            snap.totals.project_count
        );
        for a in &snap.agents {
            println!(
                "  Agent {:14} => tokens: {:>10}, cost: ${:>6.2}, secs: {:>6}, sessions: {}",
                a.label, a.tokens.total, a.estimated_cost_usd, a.active_seconds, a.sessions
            );
        }
        assert_eq!(snap.agents.len(), 3);
    }
}

