mod models;
mod parsers;
mod pricing;
mod settings;

use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{LogicalSize, Manager, PhysicalPosition, Position, Size, State};

use crate::models::UsageSnapshot;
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

fn snap_window_to_corner(
    window: &tauri::Window,
    position: &str,
    logical_width: f64,
    logical_height: f64,
) -> Result<(), String> {
    if position == "floating" {
        return Ok(());
    }

    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .or_else(|| window.primary_monitor().ok().flatten());

    let Some(mon) = monitor else {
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
    let bottom_y = work.position.y + work.size.height as i32 - win_h - margin;

    let (x, y) = match position {
        "top_left" => (left_x, top_y),
        "top_center" => (center_x, top_y),
        "top_right" => (right_x, top_y),
        "bottom_left" => (left_x, bottom_y),
        "bottom_right" => (right_x, bottom_y),
        _ => return Ok(()),
    };

    window
        .set_position(Position::Physical(PhysicalPosition::new(x, y)))
        .map_err(|e| e.to_string())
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
    let saved = settings::save_settings(new_settings)?;
    if let Ok(mut guard) = state.settings.lock() {
        *guard = saved.clone();
    }
    let is_compact = state.compact.lock().map(|g| *g).unwrap_or(false);
    let (w, h) = if is_compact {
        (COMPACT_WIDTH, COMPACT_HEIGHT)
    } else {
        (EXPANDED_WIDTH, EXPANDED_HEIGHT)
    };
    let _ = snap_window_to_corner(&window, &saved.window_position, w, h);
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
    snap_window_to_corner(&window, &saved.window_position, w, h)?;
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

    let pos = state
        .settings
        .lock()
        .map(|g| g.window_position.clone())
        .unwrap_or_else(|_| "floating".to_string());
    let _ = snap_window_to_corner(&window, &pos, w, h);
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

    tauri::Builder::default()
        .manage(AppState {
            tracker,
            settings: Mutex::new(loaded_settings),
            compact: Mutex::new(false),
        })
        .setup(move |app| {
            // Apply saved corner docking on startup if configured
            if initial_pos != "floating" {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = snap_window_to_corner(
                        &win.as_ref().window(),
                        &initial_pos,
                        EXPANDED_WIDTH,
                        EXPANDED_HEIGHT,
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
