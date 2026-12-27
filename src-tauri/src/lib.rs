mod models;
mod parsers;
mod pricing;
mod settings;

use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{LogicalSize, Manager, Monitor, PhysicalPosition, Position, Size, State};

use crate::models::{MonitorInfo, UsageSnapshot};
use crate::parsers::claude_desktop::DesktopTracker;
use crate::settings::{AppSettings, ToolConnectionStatus};

const EXPANDED_WIDTH: f64 = 404.0;
const EXPANDED_HEIGHT: f64 = 560.0;
const COMPACT_WIDTH: f64 = 348.0;
const COMPACT_HEIGHT: f64 = 52.0;
const DOCK_MARGIN_LOGICAL: f64 = 16.0;

struct AppState {
    tracker: DesktopTracker,
    settings: Mutex<AppSettings>,
    compact: Mutex<bool>,
}

fn monitor_id(mon: &Monitor, fallback_idx: usize) -> String {
    let raw = mon
        .name()
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("display-{}", fallback_idx));
    let pos = mon.position();
    format!("{}@{},{}", raw, pos.x, pos.y)
}

fn clean_monitor_name(raw: Option<&String>, index: usize) -> String {
    match raw {
        Some(n) if !n.trim().is_empty() => {
            let cleaned = n.trim().trim_start_matches("\\\\.\\");
            if cleaned.is_empty() {
                format!("Monitor {}", index)
            } else {
                format!("Monitor {} ({})", index, cleaned)
            }
        }
        _ => format!("Monitor {}", index),
    }
}

fn resolve_target_monitor(
    window: &tauri::Window,
    target_monitor: Option<&str>,
) -> Option<Monitor> {
    if let Some(target_id) = target_monitor {
        if let Ok(monitors) = window.available_monitors() {
            for (idx, mon) in monitors.into_iter().enumerate() {
                if monitor_id(&mon, idx) == target_id {
                    return Some(mon);
                }
            }
        }
    }

    window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
}

fn apply_window_placement(
    window: &tauri::Window,
    position: &str,
    target_monitor: Option<&str>,
    logical_width: f64,
    logical_height: f64,
    center_if_floating: bool,
) -> Result<(), String> {
    if position == "floating" && !center_if_floating {
        return Ok(());
    }

    let Some(mon) = resolve_target_monitor(window, target_monitor) else {
        return Ok(());
    };

    let scale = mon.scale_factor();
    let work = mon.work_area();
    let margin = (DOCK_MARGIN_LOGICAL * scale).round() as i32;
    let win_w = (logical_width * scale).round() as i32;
    let win_h = (logical_height * scale).round() as i32;

    let left_x = work.position.x + margin;
    let center_x = work.position.x + (work.size.width as i32 - win_w) / 2;
    let right_x = work.position.x + work.size.width as i32 - win_w - margin;
    let top_y = work.position.y + margin;
    let center_y = work.position.y + (work.size.height as i32 - win_h) / 2;
    let bottom_y = work.position.y + work.size.height as i32 - win_h - margin;

    let (x, y) = match position {
        "top_left" => (left_x, top_y),
        "top_center" => (center_x, top_y),
        "top_right" => (right_x, top_y),
        "bottom_left" => (left_x, bottom_y),
        "bottom_right" => (right_x, bottom_y),
        "floating" => (center_x, center_y),
        _ => return Ok(()),
    };

    window
        .set_position(Position::Physical(PhysicalPosition::new(x, y)))
        .map_err(|e| e.to_string())?;
    // Re-apply logical size so moving across different DPI monitors keeps crisp dimensions.
    let _ = window.set_size(Size::Logical(LogicalSize::new(
        logical_width,
        logical_height,
    )));
    Ok(())
}

#[tauri::command]
fn list_monitors(window: tauri::Window) -> Vec<MonitorInfo> {
    let primary = window.primary_monitor().ok().flatten();
    let primary_pos = primary.as_ref().map(|m| *m.position());
    let primary_id = primary.as_ref().map(|m| monitor_id(m, 0));

    let Ok(mut monitors) = window.available_monitors() else {
        return Vec::new();
    };

    // Sort left-to-right, then top-to-bottom so Monitor 1, 2, ... matches physical desk layout.
    monitors.sort_by(|a, b| {
        a.position()
            .x
            .cmp(&b.position().x)
            .then_with(|| a.position().y.cmp(&b.position().y))
    });

    monitors
        .iter()
        .enumerate()
        .map(|(idx, mon)| {
            let id = monitor_id(mon, idx);
            let pos = mon.position();
            let size = mon.size();
            let is_primary = primary_id.as_deref() == Some(id.as_str());

            let position_label = if is_primary {
                "Principal".to_string()
            } else if let Some(ppos) = primary_pos {
                let dx = pos.x - ppos.x;
                let dy = pos.y - ppos.y;
                if dx.abs() >= dy.abs() {
                    if dx < 0 {
                        "Esquerda".to_string()
                    } else {
                        "Direita".to_string()
                    }
                } else if dy < 0 {
                    "Acima".to_string()
                } else {
                    "Abaixo".to_string()
                }
            } else {
                "Secundário".to_string()
            };

            MonitorInfo {
                id,
                index: idx + 1,
                name: clean_monitor_name(mon.name(), idx + 1),
                is_primary,
                width: size.width,
                height: size.height,
                scale_pct: (mon.scale_factor() * 100.0).round() as u32,
                x: pos.x,
                y: pos.y,
                position_label,
            }
        })
        .collect()
}

#[tauri::command]
fn get_usage_snapshot(period: String, state: State<'_, AppState>) -> UsageSnapshot {
    let settings = state
        .settings
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    parsers::build_usage_snapshot(&period, &state.tracker, &settings)
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state
        .settings
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[tauri::command]
fn save_settings(
    window: tauri::Window,
    new_settings: AppSettings,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    let prev_monitor = state
        .settings
        .lock()
        .ok()
        .and_then(|g| g.target_monitor.clone());

    let saved = settings::save_settings(new_settings)?;
    if let Ok(mut guard) = state.settings.lock() {
        *guard = saved.clone();
    }

    let monitor_changed = prev_monitor != saved.target_monitor;
    let is_compact = state.compact.lock().map(|g| *g).unwrap_or(false);
    let (w, h) = if is_compact {
        (COMPACT_WIDTH, COMPACT_HEIGHT)
    } else {
        (EXPANDED_WIDTH, EXPANDED_HEIGHT)
    };
    let _ = apply_window_placement(
        &window,
        &saved.window_position,
        saved.target_monitor.as_deref(),
        w,
        h,
        monitor_changed,
    );
    Ok(saved)
}

#[tauri::command]
fn set_window_position(
    window: tauri::Window,
    position: String,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    let mut next = state
        .settings
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    next.window_position = position;
    let saved = settings::save_settings(next)?;
    if let Ok(mut guard) = state.settings.lock() {
        *guard = saved.clone();
    }

    let is_compact = state.compact.lock().map(|g| *g).unwrap_or(false);
    let (w, h) = if is_compact {
        (COMPACT_WIDTH, COMPACT_HEIGHT)
    } else {
        (EXPANDED_WIDTH, EXPANDED_HEIGHT)
    };
    apply_window_placement(
        &window,
        &saved.window_position,
        saved.target_monitor.as_deref(),
        w,
        h,
        false,
    )?;
    Ok(saved)
}

#[tauri::command]
fn get_tool_connections(state: State<'_, AppState>) -> Vec<ToolConnectionStatus> {
    let settings = state
        .settings
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    settings::inspect_tool_connections(&settings)
}

#[tauri::command]
fn set_always_on_top(window: tauri::Window, always_on_top: bool) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_compact_mode(
    window: tauri::Window,
    compact: bool,
    state: State<'_, AppState>,
) -> Result<(), String> {
    if let Ok(mut guard) = state.compact.lock() {
        *guard = compact;
    }
    let (w, h) = if compact {
        (COMPACT_WIDTH, COMPACT_HEIGHT)
    } else {
        (EXPANDED_WIDTH, EXPANDED_HEIGHT)
    };
    window
        .set_size(Size::Logical(LogicalSize::new(w, h)))
        .map_err(|e| e.to_string())?;

    let (pos, mon) = state
        .settings
        .lock()
        .map(|g| (g.window_position.clone(), g.target_monitor.clone()))
        .unwrap_or_else(|_| ("floating".to_string(), None));
    let _ = apply_window_placement(&window, &pos, mon.as_deref(), w, h, false);
    Ok(())
}

#[tauri::command]
fn hide_to_tray(window: tauri::Window) -> Result<(), String> {
    window.hide().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let tracker = DesktopTracker::new();
    let loaded_settings = settings::load_settings();
    let initial_pos = loaded_settings.window_position.clone();
    let initial_monitor = loaded_settings.target_monitor.clone();

    tauri::Builder::default()
        .manage(AppState {
            tracker,
            settings: Mutex::new(loaded_settings),
            compact: Mutex::new(false),
        })
        .setup(move |app| {
            if initial_pos != "floating" || initial_monitor.is_some() {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = apply_window_placement(
                        &win.as_ref().window(),
                        &initial_pos,
                        initial_monitor.as_deref(),
                        EXPANDED_WIDTH,
                        EXPANDED_HEIGHT,
                        initial_monitor.is_some(),
                    );
                }
            }

            let show_item = MenuItem::with_id(app, "show", "Mostrar Krono", true, None::<&str>)?;
            let hide_item =
                MenuItem::with_id(app, "hide", "Ocultar na bandeja", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &hide_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Krono — Agent Telemetry HUD")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "hide" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_monitors,
            get_usage_snapshot,
            get_settings,
            save_settings,
            set_window_position,
            get_tool_connections,
            set_always_on_top,
            set_compact_mode,
            hide_to_tray
        ])
        .run(tauri::generate_context!())
        .expect("error while running Krono");
}
