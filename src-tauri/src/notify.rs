//! Native notifications, with action buttons where the platform has them.
//!
//! - Linux: notify-rust over DBus. Buttons are notification actions; the
//!   desktop shows them if its notification server supports actions (GNOME
//!   and KDE do). A click on the body brings the main window back.
//! - Windows: WinRT toasts with buttons. While PomoZen runs, a click on a
//!   button or the body is delivered to us; once the toast has moved to the
//!   Action Center a body click simply launches/focuses PomoZen.
//!
//! A button press is forwarded to the main webview as `notify://action` with
//! the action id; the frontend decides what it means.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

/// A notification button: `id` goes back to the frontend, `label` is shown.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub struct NotifyAction {
    pub id: String,
    pub label: String,
}

const DEFAULT_ACTION: &str = "default";

fn activate(app: &AppHandle, action: &str) {
    if action == DEFAULT_ACTION {
        crate::windows::show_main(app);
    } else {
        let _ = app.emit_to(crate::windows::MAIN, "notify://action", action);
    }
}

/// A plain notification; a click brings the window back.
pub fn send(app: &AppHandle, title: &str, body: &str) {
    send_with_actions(app, title, body, &[]);
}

#[cfg(target_os = "linux")]
pub fn send_with_actions(app: &AppHandle, title: &str, body: &str, actions: &[NotifyAction]) {
    let app = app.clone();
    let title = title.to_owned();
    let body = body.to_owned();
    let actions = actions.to_vec();
    std::thread::spawn(move || {
        let mut notification = notify_rust::Notification::new();
        notification
            .appname("PomoZen")
            .summary(&title)
            .body(&body)
            .icon("pomozen")
            .action(DEFAULT_ACTION, "Open PomoZen");
        for action in &actions {
            notification.action(&action.id, &action.label);
        }
        match notification.show() {
            Ok(handle) => handle.wait_for_action(|action| {
                // "__closed" is reported when the notification goes away.
                if action != "__closed" {
                    activate(&app, action);
                }
            }),
            Err(_) => plugin_send(&app, &title, &body),
        }
    });
}

#[cfg(windows)]
pub fn send_with_actions(app: &AppHandle, title: &str, body: &str, actions: &[NotifyAction]) {
    use tauri_winrt_notification::Toast;

    let app_id = windows_app_id(app);
    let app = app.clone();
    let title = title.to_owned();
    let body = body.to_owned();
    let actions = actions.to_vec();
    std::thread::spawn(move || {
        let mut toast = Toast::new(&app_id).title(&title).text1(&body);
        for action in &actions {
            toast = toast.add_button(&action.label, &action.id);
        }
        let handle = app.clone();
        let shown = toast
            .on_activated(move |action| {
                activate(&handle, action.as_deref().unwrap_or(DEFAULT_ACTION));
                Ok(())
            })
            .show();
        if shown.is_err() {
            plugin_send(&app, &title, &body);
        }
    });
}

/// The installer registers the bundle identifier as the AppUserModelID; a
/// development build is not registered, so it borrows PowerShell's (the same
/// rule the notification plugin uses).
#[cfg(windows)]
fn windows_app_id(app: &AppHandle) -> String {
    let dev_build = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.to_path_buf()))
        .map(|dir| dir.ends_with("target\\debug") || dir.ends_with("target\\release"))
        .unwrap_or(true);
    if dev_build {
        tauri_winrt_notification::Toast::POWERSHELL_APP_ID.to_owned()
    } else {
        app.config().identifier.clone()
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
pub fn send_with_actions(app: &AppHandle, title: &str, body: &str, _actions: &[NotifyAction]) {
    plugin_send(app, title, body);
}

fn plugin_send(app: &AppHandle, title: &str, body: &str) {
    use tauri_plugin_notification::NotificationExt;
    let _ = app.notification().builder().title(title).body(body).show();
}

/// Lets the frontend show a native notification (e.g. "up to date").
#[tauri::command]
pub fn show_notification(app: AppHandle, title: String, body: String) {
    send(&app, &title, &body);
}
