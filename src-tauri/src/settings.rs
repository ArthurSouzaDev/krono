use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::models::AgentKind;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolConfig {
    pub agent: AgentKind,
    pub enabled: bool,
    pub custom_path: Option<String>,
}

fn default_window_position() -> String {
    "floating".to_string()
}

fn default_corner_style() -> String {
    "rounded".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub accent_color: String,
    pub opacity: f32,
    pub currency: String,
    pub brl_rate: f64,
    pub refresh_interval_secs: u64,
    #[serde(default = "default_window_position")]
    pub window_position: String,
    #[serde(default = "default_corner_style")]
    pub corner_style: String,
    #[serde(default)]
    pub transparent_mode: bool,
    #[serde(default)]
    pub target_monitor: Option<String>,
    pub tools: Vec<ToolConfig>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            accent_color: "#F59E0B".to_string(),
            opacity: 0.96,
            currency: "USD".to_string(),
            brl_rate: 5.80,
            refresh_interval_secs: 5,
            window_position: default_window_position(),
            corner_style: default_corner_style(),
            transparent_mode: false,
            target_monitor: None,
            tools: default_tool_configs(),
        }
    }
}

pub fn default_tool_configs() -> Vec<ToolConfig> {
    vec![
        ToolConfig {
            agent: AgentKind::ClaudeCode,
            enabled: true,
            custom_path: None,
        },
        ToolConfig {
            agent: AgentKind::Antigravity,
            enabled: true,
            custom_path: None,
        },
        ToolConfig {
            agent: AgentKind::ClaudeDesktop,
            enabled: true,
            custom_path: None,
        },
        ToolConfig {
            agent: AgentKind::CodexCli,
            enabled: true,
            custom_path: None,
        },
        ToolConfig {
            agent: AgentKind::GeminiCli,
            enabled: true,
            custom_path: None,
        },
        ToolConfig {
            agent: AgentKind::Cursor,
            enabled: true,
            custom_path: None,
        },
    ]
}

impl AppSettings {
    /// Ensures newly added tools are always present even when loading older settings files.
    pub fn normalized(mut self) -> Self {
        self.opacity = self.opacity.clamp(0.35, 1.0);
        if self.brl_rate <= 0.0 {
            self.brl_rate = 5.80;
        }
        if self.refresh_interval_secs < 2 {
            self.refresh_interval_secs = 2;
        }
        if !matches!(
            self.window_position.as_str(),
            "floating" | "top_left" | "top_center" | "top_right" | "bottom_left" | "bottom_right"
        ) {
            self.window_position = default_window_position();
        }
        if !matches!(self.corner_style.as_str(), "rounded" | "square") {
            self.corner_style = default_corner_style();
        }
        for def in default_tool_configs() {
            if !self.tools.iter().any(|t| t.agent == def.agent) {
                self.tools.push(def);
            }
        }
        self
    }

    pub fn tool_config(&self, agent: AgentKind) -> Option<&ToolConfig> {
        self.tools.iter().find(|t| t.agent == agent)
    }

    pub fn is_enabled(&self, agent: AgentKind) -> bool {
        self.tool_config(agent).map(|t| t.enabled).unwrap_or(true)
    }

    pub fn resolved_path(&self, agent: AgentKind) -> Option<PathBuf> {
        if let Some(cfg) = self.tool_config(agent) {
            if let Some(ref custom) = cfg.custom_path {
                let trimmed = custom.trim();
                if !trimmed.is_empty() {
                    return Some(PathBuf::from(trimmed));
                }
            }
        }
        default_path_for(agent)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolConnectionStatus {
    pub agent: AgentKind,
    pub label: String,
    pub tracking_mode: String,
    pub enabled: bool,
    pub detected: bool,
    pub resolved_path: String,
    pub custom_path: Option<String>,
    pub description: String,
}

pub fn default_path_for(agent: AgentKind) -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    match agent {
        AgentKind::ClaudeCode => Some(home.join(".claude").join("projects")),
        AgentKind::Antigravity => Some(home.join(".gemini").join("antigravity").join("brain")),
        AgentKind::ClaudeDesktop => dirs::data_local_dir().map(|d| d.join("Claude")),
        AgentKind::CodexCli => Some(home.join(".codex")),
        AgentKind::GeminiCli => Some(home.join(".gemini").join("tmp")),
        AgentKind::Cursor => Some(home.join(".cursor")),
    }
}

pub fn settings_file_path() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("krono")
        .join("settings.json")
}

pub fn load_settings() -> AppSettings {
    let path = settings_file_path();
    fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<AppSettings>(&raw).ok())
        .map(AppSettings::normalized)
        .unwrap_or_default()
}

pub fn save_settings(settings: AppSettings) -> Result<AppSettings, String> {
    let normalized = settings.normalized();
    let path = settings_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&normalized).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(normalized)
}

pub fn inspect_tool_connections(settings: &AppSettings) -> Vec<ToolConnectionStatus> {
    let order = [
        AgentKind::ClaudeCode,
        AgentKind::Antigravity,
        AgentKind::ClaudeDesktop,
        AgentKind::CodexCli,
        AgentKind::GeminiCli,
        AgentKind::Cursor,
    ];

    order
        .into_iter()
        .map(|agent| {
            let cfg = settings.tool_config(agent);
            let enabled = cfg.map(|c| c.enabled).unwrap_or(true);
            let custom_path = cfg.and_then(|c| c.custom_path.clone());
            let resolved = settings.resolved_path(agent);
            let detected = resolved
                .as_deref()
                .map(Path::exists)
                .unwrap_or(false);

            ToolConnectionStatus {
                agent,
                label: agent.label().to_string(),
                tracking_mode: agent.tracking_mode().to_string(),
                enabled,
                detected,
                resolved_path: resolved
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default(),
                custom_path,
                description: agent.description().to_string(),
            }
        })
        .collect()
}
