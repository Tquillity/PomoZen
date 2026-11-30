//! Commands for desktop settings, external links and native file dialogs.

use std::sync::atomic::Ordering;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

use crate::state::{save_settings, DesktopState};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopSettingsView {
    close_to_tray: bool,
    autostart: bool,
    tray_available: bool,
}

#[tauri::command]
pub fn get_desktop_settings(app: AppHandle, state: State<'_, DesktopState>) -> DesktopSettingsView {
    DesktopSettingsView {
        close_to_tray: state.settings().close_to_tray,
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
        tray_available: state.tray_ready.load(Ordering::SeqCst),
    }
}

#[tauri::command]
pub fn set_close_to_tray(
    app: AppHandle,
    state: State<'_, DesktopState>,
    enabled: bool,
) -> Result<(), String> {
    let settings = {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.close_to_tray = enabled;
        *settings
    };
    save_settings(&app, &settings)
}

#[tauri::command]
pub fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), String> {
    let launcher = app.autolaunch();
    let result = if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    };
    result.map_err(|e| e.to_string())
}

/// Open an http(s) link in the system browser.
#[tauri::command]
pub fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url).map_err(|e| e.to_string())?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("only http(s) links can be opened".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Ask where to save a text file and write it. Returns false if cancelled.
#[tauri::command]
pub async fn save_text_file(
    app: AppHandle,
    file_name: String,
    contents: String,
) -> Result<bool, String> {
    let (filter_name, extension) = if file_name.to_ascii_lowercase().ends_with(".csv") {
        ("CSV", "csv")
    } else {
        ("JSON", "json")
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name(&file_name)
        .add_filter(filter_name, &[extension])
        .blocking_save_file();
    let Some(path) = picked else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, contents).map_err(|e| e.to_string())?;
    Ok(true)
}
