use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use chrono::{DateTime, Local, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

use crate::models::{AgentKind, SessionRecord};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct PersistedDesktopActivity {
    /// Map of `YYYY-MM-DD` (local date) -> seconds spent with Claude Desktop in foreground.
    claude_desktop_daily_seconds: HashMap<String, u64>,
    /// Map of `YYYY-MM-DD` -> number of distinct foreground focus sessions.
    claude_desktop_daily_sessions: HashMap<String, u64>,
    last_active: Option<String>,
}

pub struct DesktopRecordBundle {
    pub record: SessionRecord,
    pub active_seconds: u64,
    pub sessions: u64,
}

#[derive(Clone)]
pub struct DesktopTracker {
    state: Arc<Mutex<TrackerState>>,
}

struct TrackerState {
    data: PersistedDesktopActivity,
    data_path: PathBuf,
    current_agent: Option<AgentKind>,
    last_was_claude_desktop: bool,
    ticks_since_flush: u32,
}

impl DesktopTracker {
    pub fn new() -> Self {
        let data_path = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("krono")
            .join("desktop_activity.json");

        let data = fs::read_to_string(&data_path)
            .ok()
            .and_then(|s| serde_json::from_str::<PersistedDesktopActivity>(&s).ok())
            .unwrap_or_default();

        let tracker = Self {
            state: Arc::new(Mutex::new(TrackerState {
                data,
                data_path,
                current_agent: None,
                last_was_claude_desktop: false,
                ticks_since_flush: 0,
            })),
        };

        tracker.spawn_watcher();
        tracker
    }

    fn spawn_watcher(&self) {
        let state = Arc::clone(&self.state);
        thread::spawn(move || loop {
            let detected = detect_foreground_agent();
            if let Ok(mut guard) = state.lock() {
                guard.current_agent = detected;
                if detected == Some(AgentKind::ClaudeDesktop) {
                    let today = Local::now().format("%Y-%m-%d").to_string();
                    *guard
                        .data
                        .claude_desktop_daily_seconds
                        .entry(today.clone())
                        .or_insert(0) += 2;

                    if !guard.last_was_claude_desktop {
                        *guard
                            .data
                            .claude_desktop_daily_sessions
                            .entry(today)
                            .or_insert(0) += 1;
                    }
                    guard.data.last_active = Some(Utc::now().to_rfc3339());
                    guard.last_was_claude_desktop = true;
                    guard.ticks_since_flush += 1;

                    if guard.ticks_since_flush >= 10 {
                        guard.ticks_since_flush = 0;
                        persist(&guard.data_path, &guard.data);
                    }
                } else {
                    if guard.last_was_claude_desktop {
                        persist(&guard.data_path, &guard.data);
                        guard.ticks_since_flush = 0;
                    }
                    guard.last_was_claude_desktop = false;
                }
            }
            thread::sleep(Duration::from_secs(2));
        });
    }

    pub fn current_foreground_agent(&self) -> Option<AgentKind> {
        self.state.lock().ok().and_then(|g| g.current_agent)
    }

    pub fn collect_record(&self, period: &str) -> DesktopRecordBundle {
        let today = Local::now().date_naive();
        let min_date: Option<NaiveDate> = match period {
            "today" => Some(today),
            "7d" => Some(today - chrono::Duration::days(6)),
            "30d" => Some(today - chrono::Duration::days(29)),
            _ => None,
        };

        let mut active_seconds = 0u64;
        let mut sessions = 0u64;
        let mut last_active: Option<DateTime<Utc>> = None;

        if let Ok(guard) = self.state.lock() {
            for (date_str, secs) in &guard.data.claude_desktop_daily_seconds {
                if let Ok(d) = NaiveDate::parse_from_str(date_str, "%Y-%m-%d") {
                    if min_date.map(|m| d >= m).unwrap_or(true) {
                        active_seconds = active_seconds.saturating_add(*secs);
                    }
                }
            }
            for (date_str, count) in &guard.data.claude_desktop_daily_sessions {
                if let Ok(d) = NaiveDate::parse_from_str(date_str, "%Y-%m-%d") {
                    if min_date.map(|m| d >= m).unwrap_or(true) {
                        sessions = sessions.saturating_add(*count);
                    }
                }
            }
            if let Some(ref la) = guard.data.last_active {
                last_active = DateTime::parse_from_rfc3339(la)
                    .ok()
                    .map(|dt| dt.with_timezone(&Utc));
            }
        }

        let record = SessionRecord {
            agent: AgentKind::ClaudeDesktop,
            session_id: "claude-desktop-window".to_string(),
            project_name: "Claude Desktop".to_string(),
            project_path: None,
            active_seconds,
            last_active,
            model_calls: Vec::new(),
        };

        DesktopRecordBundle {
            record,
            active_seconds,
            sessions,
        }
    }
}

fn persist(path: &PathBuf, data: &PersistedDesktopActivity) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let _ = fs::write(path, json);
    }
}

#[cfg(windows)]
fn detect_foreground_agent() -> Option<AgentKind> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
    };

    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return None;
        }

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }

        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        let mut proc_name = String::new();
        if !handle.is_null() {
            let mut buf = [0u16; 512];
            let mut size = buf.len() as u32;
            if QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size) != 0 {
                let full = String::from_utf16_lossy(&buf[..size as usize]);
                if let Some(exe) = full.rsplit('\\').next() {
                    proc_name = exe.to_lowercase();
                }
            }
            CloseHandle(handle);
        }

        let mut title_buf = [0u16; 256];
        let title_len = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
        let title = if title_len > 0 {
            String::from_utf16_lossy(&title_buf[..title_len as usize]).to_lowercase()
        } else {
            String::new()
        };

        if proc_name == "claude.exe" {
            return Some(AgentKind::ClaudeDesktop);
        }
        if proc_name.contains("antigravity") || title.contains("antigravity") {
            return Some(AgentKind::Antigravity);
        }
        if (proc_name.contains("windowsterminal") || proc_name.contains("code.exe") || proc_name.contains("pwsh") || proc_name.contains("powershell"))
            && title.contains("claude")
        {
            return Some(AgentKind::ClaudeCode);
        }

        None
    }
}

#[cfg(not(windows))]
fn detect_foreground_agent() -> Option<AgentKind> {
    None
}
