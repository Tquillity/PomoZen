//! Main window visibility and the always-on-top mini timer window.

use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::state::DesktopState;

pub const MAIN: &str = "main";
pub const MINI: &str = "mini";

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        app.state::<DesktopState>()
            .main_shown
            .store(true, Ordering::SeqCst);
        // The webview may have been throttled while hidden: resync now.
        let _ = app.emit_to(MAIN, "system://resume", ());
    }
}

pub fn toggle_main(app: &AppHandle) {
    let Some(window) = app.get_webview_window(MAIN) else {
        return;
    };
    let visible = window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false);
    if !visible {
        show_main(app);
    } else if app
        .state::<DesktopState>()
        .tray_ready
        .load(Ordering::SeqCst)
    {
        let _ = window.hide();
    } else {
        // Without a tray icon a hidden window could not be brought back.
        let _ = window.minimize();
    }
}

pub fn toggle_mini(app: &AppHandle) {
    if let Some(mini) = app.get_webview_window(MINI) {
        let _ = mini.close();
        return;
    }
    // Building a window from a sync command, menu or shortcut handler can
    // deadlock on Windows (documented Tauri limitation), so build it off the
    // calling thread.
    let app = app.clone();
    std::thread::spawn(move || build_mini(&app));
}

fn build_mini(app: &AppHandle) {
    let built = WebviewWindowBuilder::new(app, MINI, WebviewUrl::App("index.html#mini".into()))
        .title("PomoZen Mini")
        .inner_size(240.0, 96.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .transparent(false)
        .use_https_scheme(true)
        .focused(true)
        .build();
    if let Err(err) = built {
        eprintln!("PomoZen: could not open the mini timer: {err}");
    }
}

/// Show the main window unless the app was autostarted into the tray.
fn show_initial(app: &AppHandle) {
    let state = app.state::<DesktopState>();
    if state.main_shown.swap(true, Ordering::SeqCst) {
        return;
    }
    if state.start_hidden && state.tray_ready.load(Ordering::SeqCst) {
        return;
    }
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The window starts hidden (no white flash); if the frontend never reports
/// that it rendered, show it anyway after a few seconds.
pub fn schedule_show_fallback(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(4));
        show_initial(&app);
    });
}

/// Called by the main window after its first paint.
#[tauri::command]
pub fn frontend_ready(app: AppHandle, window: tauri::WebviewWindow) {
    if window.label() == MAIN {
        show_initial(&app);
    }
}
