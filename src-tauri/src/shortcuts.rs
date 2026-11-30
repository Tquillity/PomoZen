//! Global keyboard shortcuts (X11 and Windows; Wayland compositors generally
//! do not allow them, use `pomozen --toggle` instead).

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Wry};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn toggle_timer() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP)
}

fn toggle_window() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyO)
}

pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            if shortcut == &toggle_timer() {
                crate::actions::run(app, "toggle");
            } else if shortcut == &toggle_window() {
                crate::actions::run(app, "window:toggle");
            }
        })
        .build()
}

/// Register the shortcuts; another app may already own them, which is not
/// fatal.
pub fn register(app: &AppHandle) {
    for shortcut in [toggle_timer(), toggle_window()] {
        if let Err(err) = app.global_shortcut().register(shortcut) {
            eprintln!("PomoZen: global shortcut unavailable: {err}");
        }
    }
}
