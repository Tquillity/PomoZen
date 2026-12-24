//! Shared desktop state and the small persisted desktop-only settings file.

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::timer::TimerState;

const SETTINGS_FILE: &str = "desktop-settings.json";

/// Desktop-only preferences. Kept outside of the webview's localStorage so
/// Rust can read them before the frontend has loaded (e.g. on close).
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DesktopSettings {
    pub close_to_tray: bool,
    /// Pause a running focus session after `idle_minutes` without input.
    pub idle_pause: bool,
    pub idle_minutes: u32,
    /// Silence other apps' notification banners during focus (GNOME only).
    pub focus_dnd: bool,
}

impl Default for DesktopSettings {
    fn default() -> Self {
        Self {
            close_to_tray: true,
            idle_pause: false,
            idle_minutes: crate::idle::DEFAULT_MINUTES,
            focus_dnd: false,
        }
    }
}

pub struct DesktopState {
    pub settings: Mutex<DesktopSettings>,
    /// The tray icon was created. Hiding the window is only allowed when the
    /// user has a way to bring it back.
    pub tray_ready: AtomicBool,
    /// Set by "Quit" so the close handler lets the window go.
    pub quitting: AtomicBool,
    /// Launched with `--minimized` (autostart): stay in the tray.
    pub start_hidden: bool,
    /// The main window has been shown once (by the frontend or the fallback).
    pub main_shown: AtomicBool,
    pub timer: Mutex<TimerState>,
    /// Version of an available update, reported by the frontend updater.
    pub update_version: Mutex<Option<String>>,
}

impl DesktopState {
    pub fn new(settings: DesktopSettings, start_hidden: bool) -> Self {
        Self {
            settings: Mutex::new(settings),
            tray_ready: AtomicBool::new(false),
            quitting: AtomicBool::new(false),
            start_hidden,
            main_shown: AtomicBool::new(false),
            timer: Mutex::new(TimerState::default()),
            update_version: Mutex::new(None),
        }
    }

    pub fn settings(&self) -> DesktopSettings {
        *self.settings.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn update_version(&self) -> Option<String> {
        self.update_version
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }
}

/// A file in the app's config directory.
pub fn config_file(app: &AppHandle, name: &str) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join(name))
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    config_file(app, SETTINGS_FILE)
}

pub fn load_settings(app: &AppHandle) -> DesktopSettings {
    settings_path(app)
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

pub fn save_settings(app: &AppHandle, settings: &DesktopSettings) -> Result<(), String> {
    let path = settings_path(app).ok_or("no config directory")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let raw = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    // Atomic, so a crash mid-write can't leave a truncated file that silently
    // resets every desktop setting on the next start.
    crate::datastore::atomic_write(&path, raw.as_bytes()).map_err(|e| e.to_string())
}
