use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentKind {
    ClaudeCode,
    Antigravity,
    ClaudeDesktop,
    CodexCli,
    GeminiCli,
    Cursor,
}

impl AgentKind {
    pub fn label(&self) -> &'static str {
        match self {
            AgentKind::ClaudeCode => "Claude Code",
            AgentKind::Antigravity => "Antigravity",
            AgentKind::ClaudeDesktop => "Claude Desktop",
            AgentKind::CodexCli => "Codex CLI",
            AgentKind::GeminiCli => "Gemini CLI",
            AgentKind::Cursor => "Cursor",
        }
    }

    pub fn tracking_mode(&self) -> &'static str {
        match self {
            AgentKind::ClaudeCode
            | AgentKind::Antigravity
            | AgentKind::CodexCli
            | AgentKind::GeminiCli => "logs",
            AgentKind::ClaudeDesktop | AgentKind::Cursor => "window",
        }
    }

    pub fn description(&self) -> &'static str {
        match self {
            AgentKind::ClaudeCode => "Lê logs .jsonl em ~/.claude/projects (tokens exatos e custo)",
            AgentKind::Antigravity => "Lê transcrições em ~/.gemini/antigravity/brain (tokens exatos)",
            AgentKind::ClaudeDesktop => "Monitora tempo de janela ativa de Claude.exe no Windows",
            AgentKind::CodexCli => "Lê sessões .jsonl do OpenAI Codex CLI em ~/.codex",
            AgentKind::GeminiCli => "Lê históricos JSON do Gemini CLI em ~/.gemini/tmp",
            AgentKind::Cursor => "Monitora tempo de janela ativa de Cursor.exe no Windows",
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

/// Per-agent spending breakdown used inside both ProjectStats and SessionSummary.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSpend {
    pub agent: AgentKind,
    pub label: String,
    pub tracking_mode: String,
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub active_seconds: u64,
    pub sessions: u64,
    pub share_pct: f64,
    pub models: Vec<ModelUsage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSummary {
    pub id: String,
    pub project_id: String,
    pub project_name: String,
    pub project_path: Option<String>,
    pub started_at: Option<String>,
    pub last_active: Option<String>,
    pub active_seconds: u64,
    pub tokens: TokenBreakdown,
    pub estimated_cost_usd: f64,
    pub agents: Vec<AgentSpend>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectStats {
    pub id: String,
    pub name: String,
    pub path: Option<String>,
    pub agents: Vec<AgentKind>,
    pub agent_breakdown: Vec<AgentSpend>,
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
    pub enabled: bool,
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
pub struct MonitorInfo {
    pub id: String,
    pub index: usize,
    pub name: String,
    pub is_primary: bool,
    pub width: u32,
    pub height: u32,
    pub scale_pct: u32,
    pub x: i32,
    pub y: i32,
    pub position_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSnapshot {
    pub period: String,
    pub generated_at: String,
    pub totals: UsageTotals,
    pub agents: Vec<AgentSummary>,
    pub projects: Vec<ProjectStats>,
    pub sessions: Vec<SessionSummary>,
    pub active_window_agent: Option<AgentKind>,
}

/// Internal normalized record produced by each agent parser before aggregation.
#[derive(Debug, Clone)]
pub struct SessionRecord {
    pub agent: AgentKind,
    pub session_id: String,
    pub project_name: String,
    pub project_path: Option<String>,
    pub active_seconds: u64,
    pub started_at: Option<chrono::DateTime<chrono::Utc>>,
    pub last_active: Option<chrono::DateTime<chrono::Utc>>,
    pub model_calls: Vec<ModelCall>,
}

#[derive(Debug, Clone)]
pub struct ModelCall {
    pub model: String,
    pub tokens: TokenBreakdown,
    pub cost_usd: f64,
}
