use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentKind {
    ClaudeCode,
    Antigravity,
    ClaudeDesktop,
}

impl AgentKind {
    pub fn label(&self) -> &'static str {
        match self {
            AgentKind::ClaudeCode => "Claude Code",
            AgentKind::Antigravity => "Antigravity",
            AgentKind::ClaudeDesktop => "Claude Desktop",
        }
    }

    pub fn tracking_mode(&self) -> &'static str {
        match self {
            AgentKind::ClaudeCode => "logs",
            AgentKind::Antigravity => "logs",
            AgentKind::ClaudeDesktop => "window",
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenBreakdown {
    pub input: u64,
    pub output: u64,
    pub cache_read: u64,
    pub cache_write: u64,
    pub total: u64,
}

impl TokenBreakdown {
    pub fn add(&mut self, other: &TokenBreakdown) {
        self.input = self.input.saturating_add(other.input);
        self.output = self.output.saturating_add(other.output);
        self.cache_read = self.cache_read.saturating_add(other.cache_read);
        self.cache_write = self.cache_write.saturating_add(other.cache_write);
        self.total = self
            .input
            .saturating_add(self.output)
            .saturating_add(self.cache_read)
            .saturating_add(self.cache_write);
    }

    pub fn from_parts(input: u64, output: u64, cache_read: u64, cache_write: u64) -> Self {
        Self {
            input,
            output,
            cache_read,
            cache_write,
            total: input
                .saturating_add(output)
                .saturating_add(cache_read)
                .saturating_add(cache_write),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelUsage {
    pub model: String,
    pub agent: AgentKind,
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub calls: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectStats {
    pub id: String,
    pub name: String,
    pub path: Option<String>,
    pub agents: Vec<AgentKind>,
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub active_seconds: u64,
    pub sessions: u64,
    pub last_active: Option<String>,
    pub models: Vec<ModelUsage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSummary {
    pub agent: AgentKind,
    pub label: String,
    pub tracking_mode: String,
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub active_seconds: u64,
    pub sessions: u64,
    pub is_live: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageTotals {
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub active_seconds: u64,
    pub sessions: u64,
    pub project_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSnapshot {
    pub period: String,
    pub generated_at: String,
    pub totals: UsageTotals,
    pub agents: Vec<AgentSummary>,
    pub projects: Vec<ProjectStats>,
    pub active_window_agent: Option<AgentKind>,
}

/// Internal normalized record produced by each agent parser before aggregation.
#[derive(Debug, Clone)]
pub struct SessionRecord {
    pub agent: AgentKind,
    #[allow(dead_code)]
    pub session_id: String,
    pub project_name: String,
    pub project_path: Option<String>,
    pub active_seconds: u64,
    pub last_active: Option<chrono::DateTime<chrono::Utc>>,
    pub model_calls: Vec<ModelCall>,
}

#[derive(Debug, Clone)]
pub struct ModelCall {
    pub model: String,
    pub tokens: TokenBreakdown,
    pub cost_usd: f64,
}
