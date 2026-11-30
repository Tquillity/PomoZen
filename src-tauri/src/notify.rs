//! Native "session complete" notifications.

use tauri::AppHandle;

/// Linux: notify-rust directly, with a default action so clicking the
/// notification brings the main window back.
#[cfg(target_os = "linux")]
pub fn send(app: &AppHandle, title: &str, body: &str) {
    let app = app.clone();
    let title = title.to_owned();
    let body = body.to_owned();
    std::thread::spawn(move || {
        let shown = notify_rust::Notification::new()
            .appname("PomoZen")
            .summary(&title)
            .body(&body)
            .icon("pomozen")
            .action("default", "Open PomoZen")
            .show();
        match shown {
            Ok(handle) => handle.wait_for_action(|action| {
                if action == "default" {
                    crate::windows::show_main(&app);
                }
            }),
            Err(_) => plugin_send(&app, &title, &body),
        }
    });
}

/// Windows (and other platforms): the notification plugin. On Windows a click
/// on the toast activates the app; with single-instance that focuses the
/// running window.
#[cfg(not(target_os = "linux"))]
pub fn send(app: &AppHandle, title: &str, body: &str) {
    plugin_send(app, title, body);
}

fn plugin_send(app: &AppHandle, title: &str, body: &str) {
    use tauri_plugin_notification::NotificationExt;
    let _ = app.notification().builder().title(title).body(body).show();
}
