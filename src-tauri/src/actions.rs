//! Actions shared by the tray menu, the mini window, global shortcuts and
//! command-line flags. Timer actions are forwarded to the main webview, which
//! owns the timer and calls its store actions.

use std::sync::atomic::Ordering;

use tauri::{AppHandle, Emitter, Manager};

use crate::state::DesktopState;
use crate::windows;

const TIMER_ACTIONS: &[&str] = &[
    "toggle",
    "skip",
    "reset",
    "mode:pomodoro",
    "mode:short",
    "mode:long",
];

pub fn run(app: &AppHandle, action: &str) {
    match action {
        a if TIMER_ACTIONS.contains(&a) => {
            let _ = app.emit_to(windows::MAIN, "tray://action", a);
        }
        "window:show" => windows::show_main(app),
        "window:toggle" => windows::toggle_main(app),
        "window:mini" => windows::toggle_mini(app),
        "mini:expand" => {
            windows::show_main(app);
            if let Some(mini) = app.get_webview_window(windows::MINI) {
                let _ = mini.close();
            }
        }
        // "Check for updates", or "Install update vX" once one was found.
        "updates" => {
            let event = if app.state::<DesktopState>().update_version().is_some() {
                "tray://install-update"
            } else {
                "tray://check-updates"
            };
            let _ = app.emit_to(windows::MAIN, event, ());
        }
        "quit" => quit(app),
        _ => {}
    }
}

pub fn quit(app: &AppHandle) {
    app.state::<DesktopState>()
        .quitting
        .store(true, Ordering::SeqCst);
    app.exit(0);
}

/// Flags passed to a second `pomozen` launch (forwarded by single-instance),
/// so Wayland users can bind e.g. `pomozen --toggle` to a desktop shortcut.
pub fn handle_second_instance(app: &AppHandle, args: &[String]) {
    let has = |flag: &str| args.iter().any(|a| a == flag);
    if has("--toggle") {
        run(app, "toggle");
    } else if has("--mini") {
        run(app, "window:mini");
    } else {
        // `--show` or a plain relaunch.
        windows::show_main(app);
    }
}

#[tauri::command]
pub fn desktop_action(app: AppHandle, action: String) {
    run(&app, &action);
}
