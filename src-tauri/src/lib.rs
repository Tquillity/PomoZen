use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Launching PomoZen a second time focuses the running window instead
        // of starting a second timer with its own copy of the state.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        // Remembers window size and position between launches.
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Bridges the web `Notification` API to native OS notifications.
        .plugin(tauri_plugin_notification::init())
        // Signed auto-updates from GitHub Releases, and relaunch after install.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .run(tauri::generate_context!())
        .expect("error while running PomoZen");
}
