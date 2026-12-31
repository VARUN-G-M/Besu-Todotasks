pub mod position;
pub mod storage;

use position::{
    compute_panel_geometry, find_monitor_containing_point, pick_primary_monitor,
    resolve_icon_position, MonitorWorkArea, PixelRect, SavedIconPosition, ICON_LOGICAL_SIZE,
    PANEL_MAX_HEIGHT_LOGICAL,
};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use storage::{load_data_from_dir, save_data_to_dir, BesuData};
use tauri::menu::{CheckMenuItem, CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, State, WindowEvent,
    Wry,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as AutostartExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_store::StoreExt;

const SETTINGS_STORE_FILE: &str = "besu-settings.json";
const ICON_POSITION_KEY: &str = "iconPosition";

static SAVE_GENERATION: AtomicU64 = AtomicU64::new(0);
static SAVE_WORKER_ACTIVE: AtomicBool = AtomicBool::new(false);

pub struct AppRuntimeState {
    pub desired_panel_height: Mutex<f64>,
    pub shortcut_registered: Mutex<bool>,
    pub tray_autostart_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

impl Default for AppRuntimeState {
    fn default() -> Self {
        Self {
            desired_panel_height: Mutex::new(PANEL_MAX_HEIGHT_LOGICAL),
            shortcut_registered: Mutex::new(false),
            tray_autostart_item: Mutex::new(None),
        }
    }
}

fn collect_monitors(app: &AppHandle) -> Vec<MonitorWorkArea> {
    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    let Ok(monitors) = app.available_monitors() else {
        return Vec::new();
    };

    monitors
        .into_iter()
        .map(|m| {
            let name = m.name().cloned();
            let wa = m.work_area();
            let is_primary = match (&primary_name, &name) {
                (Some(p), Some(n)) => p == n,
                _ => wa.position.x == 0 && wa.position.y == 0,
            };
            MonitorWorkArea {
                name,
                x: wa.position.x,
                y: wa.position.y,
                width: wa.size.width,
                height: wa.size.height,
                scale_factor: m.scale_factor(),
                is_primary,
            }
        })
        .collect()
}

fn read_saved_icon_position(app: &AppHandle) -> Option<SavedIconPosition> {
    let store = app.store(SETTINGS_STORE_FILE).ok()?;
    let val = store.get(ICON_POSITION_KEY)?;
    serde_json::from_value(val).ok()
}

fn write_saved_icon_position(app: &AppHandle) {
    let Some(icon) = app.get_webview_window("icon") else {
        return;
    };
    let Ok(pos) = icon.outer_position() else {
        return;
    };
    let monitors = collect_monitors(app);
    let current_mon = icon
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let wa = m.work_area();
            MonitorWorkArea {
                name: m.name().cloned(),
                x: wa.position.x,
                y: wa.position.y,
                width: wa.size.width,
                height: wa.size.height,
                scale_factor: m.scale_factor(),
                is_primary: false,
            }
        })
        .or_else(|| find_monitor_containing_point(&monitors, pos.x + 16, pos.y + 16).cloned())
        .or_else(|| pick_primary_monitor(&monitors).cloned());

    let Some(mon) = current_mon else {
        return;
    };

    let scale = mon.scale_factor.max(0.5);
    let payload = SavedIconPosition {
        monitor_name: mon.name,
        scale_factor: scale,
        logical_offset_x: (pos.x - mon.x) as f64 / scale,
        logical_offset_y: (pos.y - mon.y) as f64 / scale,
        physical_x: pos.x,
        physical_y: pos.y,
    };

    if let Ok(store) = app.store(SETTINGS_STORE_FILE) {
        if let Ok(json_val) = serde_json::to_value(&payload) {
            store.set(ICON_POSITION_KEY, json_val);
            let _ = store.save();
        }
    }
}

fn schedule_debounced_position_save(app: &AppHandle) {
    SAVE_GENERATION.fetch_add(1, Ordering::SeqCst);
    if SAVE_WORKER_ACTIVE
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }

    let handle = app.clone();
    std::thread::spawn(move || loop {
        let observed = SAVE_GENERATION.load(Ordering::SeqCst);
        std::thread::sleep(Duration::from_millis(350));
        if SAVE_GENERATION.load(Ordering::SeqCst) == observed {
            write_saved_icon_position(&handle);
            SAVE_WORKER_ACTIVE.store(false, Ordering::SeqCst);
            if SAVE_GENERATION.load(Ordering::SeqCst) != observed
                && SAVE_WORKER_ACTIVE
                    .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                    .is_ok()
            {
                continue;
            }
            break;
        }
    });
}

fn restore_icon_window_position(app: &AppHandle) {
    let Some(icon) = app.get_webview_window("icon") else {
        return;
    };
    let monitors = collect_monitors(app);
    let saved = read_saved_icon_position(app);
    let (x, y) = resolve_icon_position(saved.as_ref(), &monitors);
    let _ = icon.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

fn position_panel_beside_icon(app: &AppHandle) {
    let Some(icon) = app.get_webview_window("icon") else {
        return;
    };
    let Some(panel) = app.get_webview_window("panel") else {
        return;
    };

    let Ok(icon_pos) = icon.outer_position() else {
        return;
    };
    let monitors = collect_monitors(app);

    let mon = icon
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let wa = m.work_area();
            MonitorWorkArea {
                name: m.name().cloned(),
                x: wa.position.x,
                y: wa.position.y,
                width: wa.size.width,
                height: wa.size.height,
                scale_factor: m.scale_factor(),
                is_primary: false,
            }
        })
        .or_else(|| {
            find_monitor_containing_point(&monitors, icon_pos.x + 16, icon_pos.y + 16).cloned()
        })
        .or_else(|| pick_primary_monitor(&monitors).cloned());

    let Some(work_area) = mon else {
        return;
    };

    let icon_size = icon.outer_size().unwrap_or_else(|_| {
        let px = (ICON_LOGICAL_SIZE * work_area.scale_factor).round() as u32;
        PhysicalSize::new(px, px)
    });

    let desired_h = app
        .try_state::<AppRuntimeState>()
        .and_then(|s| s.desired_panel_height.lock().ok().map(|g| *g))
        .unwrap_or(PANEL_MAX_HEIGHT_LOGICAL);

    let icon_rect = PixelRect {
        x: icon_pos.x,
        y: icon_pos.y,
        width: icon_size.width,
        height: icon_size.height,
    };

    let panel_rect = compute_panel_geometry(icon_rect, desired_h, &work_area);
    let _ = panel.set_size(Size::Physical(PhysicalSize::new(
        panel_rect.width,
        panel_rect.height,
    )));
    let _ = panel.set_position(Position::Physical(PhysicalPosition::new(
        panel_rect.x,
        panel_rect.y,
    )));
}

fn show_panel_internal(app: &AppHandle, quick_add: bool) -> Result<(), String> {
    let panel = app
        .get_webview_window("panel")
        .ok_or_else(|| "Panel window not found".to_string())?;
    position_panel_beside_icon(app);
    panel
        .show()
        .map_err(|e| format!("Failed showing panel: {e}"))?;
    let _ = panel.set_focus();
    if quick_add {
        let _ = panel.emit("besu://quick-add", ());
    } else {
        let _ = panel.emit("besu://panel-opened", ());
    }
    Ok(())
}

fn hide_panel_internal(app: &AppHandle) -> Result<(), String> {
    let panel = app
        .get_webview_window("panel")
        .ok_or_else(|| "Panel window not found".to_string())?;
    panel
        .hide()
        .map_err(|e| format!("Failed hiding panel: {e}"))?;
    Ok(())
}

fn toggle_panel_internal(app: &AppHandle) -> Result<bool, String> {
    let panel = app
        .get_webview_window("panel")
        .ok_or_else(|| "Panel window not found".to_string())?;
    let is_visible = panel.is_visible().unwrap_or(false);
    if is_visible {
        hide_panel_internal(app)?;
        Ok(false)
    } else {
        show_panel_internal(app, false)?;
        Ok(true)
    }
}

fn toggle_autostart_and_sync(app: &AppHandle) {
    let mgr = app.autolaunch();
    let currently = mgr.is_enabled().unwrap_or(false);
    let result = if currently {
        mgr.disable()
    } else {
        mgr.enable()
    };
    if result.is_ok() {
        let next_state = mgr.is_enabled().unwrap_or(!currently);
        if let Some(state) = app.try_state::<AppRuntimeState>() {
            if let Ok(guard) = state.tray_autostart_item.lock() {
                if let Some(item) = guard.as_ref() {
                    let _ = item.set_checked(next_state);
                }
            }
        }
    }
}

#[tauri::command]
fn load_tasks_data(app: AppHandle) -> Result<BesuData, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed resolving app data dir: {e}"))?;
    let data = load_data_from_dir(&dir)?;
    let pending = data.pending_count();
    if let Some(icon) = app.get_webview_window("icon") {
        let _ = icon.emit("besu://pending-count", pending);
    }
    Ok(data)
}

#[tauri::command]
fn save_tasks_data(app: AppHandle, data: BesuData) -> Result<usize, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed resolving app data dir: {e}"))?;
    save_data_to_dir(&dir, &data)?;
    let pending = data.pending_count();
    if let Some(icon) = app.get_webview_window("icon") {
        let _ = icon.emit("besu://pending-count", pending);
    }
    Ok(pending)
}

#[tauri::command]
fn get_pending_count(app: AppHandle) -> Result<usize, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed resolving app data dir: {e}"))?;
    let data = load_data_from_dir(&dir)?;
    Ok(data.pending_count())
}

#[tauri::command]
fn toggle_panel(app: AppHandle) -> Result<bool, String> {
    toggle_panel_internal(&app)
}

#[tauri::command]
fn show_panel(app: AppHandle, quick_add: bool) -> Result<(), String> {
    show_panel_internal(&app, quick_add)
}

#[tauri::command]
fn hide_panel(app: AppHandle) -> Result<(), String> {
    hide_panel_internal(&app)
}

#[tauri::command]
fn set_panel_height(
    app: AppHandle,
    state: State<AppRuntimeState>,
    height: f64,
) -> Result<(), String> {
    if let Ok(mut guard) = state.desired_panel_height.lock() {
        *guard = height;
    }
    if let Some(panel) = app.get_webview_window("panel") {
        if panel.is_visible().unwrap_or(false) {
            position_panel_beside_icon(&app);
        }
    }
    Ok(())
}

#[tauri::command]
fn is_shortcut_available(state: State<AppRuntimeState>) -> bool {
    state
        .shortcut_registered
        .lock()
        .map(|g| *g)
        .unwrap_or(false)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    write_saved_icon_position(&app);
    app.exit(0);
}

#[tauri::command]
fn show_icon_menu(app: AppHandle) -> Result<(), String> {
    let icon = app
        .get_webview_window("icon")
        .ok_or_else(|| "Icon window not found".to_string())?;
    let panel_visible = app
        .get_webview_window("panel")
        .and_then(|p| p.is_visible().ok())
        .unwrap_or(false);
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    let toggle_label = if panel_visible { "Hide Panel" } else { "Show Panel" };
    let toggle_item = MenuItemBuilder::with_id("icon_toggle", toggle_label)
        .build(&app)
        .map_err(|e| e.to_string())?;
    let autostart_item = CheckMenuItemBuilder::with_id("icon_autostart", "Launch at Startup")
        .checked(autostart_enabled)
        .build(&app)
        .map_err(|e| e.to_string())?;
    let quit_item = MenuItemBuilder::with_id("icon_quit", "Quit Besu")
        .build(&app)
        .map_err(|e| e.to_string())?;

    let menu = MenuBuilder::new(&app)
        .item(&toggle_item)
        .item(&autostart_item)
        .separator()
        .item(&quit_item)
        .build()
        .map_err(|e| e.to_string())?;

    icon.popup_menu(&menu).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppRuntimeState::default())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = show_panel_internal(app, false);
        }))
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            load_tasks_data,
            save_tasks_data,
            get_pending_count,
            toggle_panel,
            show_panel,
            hide_panel,
            set_panel_height,
            is_shortcut_available,
            quit_app,
            show_icon_menu
        ])
        .setup(|app| {
            let handle = app.handle();

            // 1. Restore icon position across monitors/DPI and show icon window
            restore_icon_window_position(handle);
            if let Some(icon) = app.get_webview_window("icon") {
                let _ = icon.show();
            }

            // 2. Build system tray menu: Show/Hide, Launch at Startup (off by default), Quit
            let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);
            let toggle_item = MenuItemBuilder::with_id("toggle", "Show/Hide").build(app)?;
            let autostart_item = CheckMenuItemBuilder::with_id("autostart", "Launch at Startup")
                .checked(autostart_enabled)
                .build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

            let tray_menu = MenuBuilder::new(app)
                .item(&toggle_item)
                .item(&autostart_item)
                .separator()
                .item(&quit_item)
                .build()?;

            if let Some(state) = app.try_state::<AppRuntimeState>() {
                if let Ok(mut guard) = state.tray_autostart_item.lock() {
                    *guard = Some(autostart_item.clone());
                }
            }

            let mut tray_builder = TrayIconBuilder::with_id("besu-tray")
                .tooltip("Besu — Tasks")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "toggle" => {
                        let _ = toggle_panel_internal(app);
                    }
                    "autostart" => {
                        toggle_autostart_and_sync(app);
                    }
                    "quit" => {
                        write_saved_icon_position(app);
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
                        let _ = toggle_panel_internal(tray.app_handle());
                    }
                });

            if let Some(default_icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(default_icon.clone());
            }
            tray_builder.build(app)?;

            app.on_menu_event(|app, event| match event.id().as_ref() {
                "icon_toggle" => {
                    let _ = toggle_panel_internal(app);
                }
                "icon_autostart" => {
                    toggle_autostart_and_sync(app);
                }
                "icon_quit" => {
                    write_saved_icon_position(app);
                    app.exit(0);
                }
                _ => {}
            });

            // 3. Register Ctrl+Alt+B global shortcut without crashing if already taken
            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyB);
            match app.global_shortcut().on_shortcut(shortcut, |app, _shortcut, event| {
                if event.state() == ShortcutState::Pressed {
                    let _ = show_panel_internal(app, true);
                }
            }) {
                Ok(_) => {
                    if let Some(state) = app.try_state::<AppRuntimeState>() {
                        if let Ok(mut guard) = state.shortcut_registered.lock() {
                            *guard = true;
                        }
                    }
                }
                Err(err) => {
                    eprintln!("Global shortcut Ctrl+Alt+B could not be registered: {err}");
                }
            }

            // 4. Listen for icon window moves/DPI changes and panel close requests
            let app_for_icon = handle.clone();
            if let Some(icon) = app.get_webview_window("icon") {
                icon.on_window_event(move |event| match event {
                    WindowEvent::Moved(_) => {
                        if let Some(panel) = app_for_icon.get_webview_window("panel") {
                            if panel.is_visible().unwrap_or(false) {
                                position_panel_beside_icon(&app_for_icon);
                            }
                        }
                        schedule_debounced_position_save(&app_for_icon);
                    }
                    WindowEvent::ScaleFactorChanged { .. } => {
                        restore_icon_window_position(&app_for_icon);
                        if let Some(panel) = app_for_icon.get_webview_window("panel") {
                            if panel.is_visible().unwrap_or(false) {
                                position_panel_beside_icon(&app_for_icon);
                            }
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                    }
                    _ => {}
                });
            }

            let app_for_panel = handle.clone();
            if let Some(panel) = app.get_webview_window("panel") {
                panel.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = hide_panel_internal(&app_for_panel);
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Besu");
}
