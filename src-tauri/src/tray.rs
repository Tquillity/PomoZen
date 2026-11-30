//! System tray icon with timer controls and a live countdown tooltip.

use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State};

use crate::actions;
use crate::state::DesktopState;
use crate::timer::TimerSnapshot;

const TRAY_ID: &str = "main";
/// Windows truncates tray tooltips at 127 characters.
const INTENTION_MAX_CHARS: usize = 60;

pub struct TrayHandles {
    toggle: MenuItem<tauri::Wry>,
    updates: MenuItem<tauri::Wry>,
    last_running: Mutex<Option<bool>>,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Start", true, None::<&str>)?;
    let skip = MenuItem::with_id(app, "skip", "Skip to next", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "Reset", true, None::<&str>)?;
    let focus = MenuItem::with_id(app, "mode:pomodoro", "Focus", true, None::<&str>)?;
    let short = MenuItem::with_id(app, "mode:short", "Short Break", true, None::<&str>)?;
    let long = MenuItem::with_id(app, "mode:long", "Long Break", true, None::<&str>)?;
    let window = MenuItem::with_id(
        app,
        "window:toggle",
        "Show / Hide window",
        true,
        None::<&str>,
    )?;
    let mini = MenuItem::with_id(app, "window:mini", "Mini timer", true, None::<&str>)?;
    let updates = MenuItem::with_id(app, "updates", "Check for updates", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit PomoZen", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle,
            &skip,
            &reset,
            &PredefinedMenuItem::separator(app)?,
            &focus,
            &short,
            &long,
            &PredefinedMenuItem::separator(app)?,
            &window,
            &mini,
            &PredefinedMenuItem::separator(app)?,
            &updates,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("PomoZen")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| actions::run(app, event.id().as_ref()))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::windows::toggle_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;

    app.manage(TrayHandles {
        toggle,
        updates,
        last_running: Mutex::new(None),
    });
    Ok(())
}

fn truncate(text: &str, max: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= max {
        text.to_owned()
    } else {
        let cut: String = text.chars().take(max - 1).collect();
        format!("{}…", cut.trim_end())
    }
}

/// Tooltip: "12:34 · Focus", the intention on a second line, and a note when
/// an update is available.
pub fn tooltip(snap: Option<&TimerSnapshot>, update: Option<&str>) -> String {
    let mut text = match snap {
        Some(snap) => {
            let mut line = format!("{} · {}", snap.clock(), snap.label());
            if !snap.is_running {
                line.push_str(" (paused)");
            }
            if let Some(intention) = snap.intention.as_deref() {
                line.push('\n');
                line.push_str(&truncate(intention, INTENTION_MAX_CHARS));
            }
            line
        }
        None => "PomoZen".to_owned(),
    };
    if update.is_some() {
        text.push_str("\nUpdate available");
    }
    text
}

fn update_version(app: &AppHandle) -> Option<String> {
    app.try_state::<DesktopState>()
        .and_then(|state| state.update_version())
}

/// Tooltip before the main window has reported any timer state.
pub fn update_idle(app: &AppHandle) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(&tooltip(None, update_version(app).as_deref())));
    }
}

pub fn update(app: &AppHandle, snap: &TimerSnapshot) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    let text = tooltip(Some(snap), update_version(app).as_deref());
    let _ = tray.set_tooltip(Some(&text));
    // GNOME/KDE app indicators ignore tooltips but can show a label.
    #[cfg(target_os = "linux")]
    {
        let label = if snap.is_running {
            snap.clock()
        } else {
            String::new()
        };
        let _ = tray.set_title(Some(&label));
    }

    if let Some(handles) = app.try_state::<TrayHandles>() {
        let mut last = handles
            .last_running
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if *last != Some(snap.is_running) {
            *last = Some(snap.is_running);
            let _ = handles
                .toggle
                .set_text(if snap.is_running { "Pause" } else { "Start" });
        }
    }
}

/// The frontend updater found an update (`Some(version)`) or none (`None`).
/// The tray menu item, tooltip and icon badge follow it.
#[tauri::command]
pub fn set_update_available(
    app: AppHandle,
    state: State<'_, DesktopState>,
    version: Option<String>,
) {
    {
        let mut current = state
            .update_version
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if *current == version {
            return;
        }
        current.clone_from(&version);
    }
    if let Some(handles) = app.try_state::<TrayHandles>() {
        let text = match version.as_deref() {
            Some(v) => format!("Install update v{}", v.trim_start_matches('v')),
            None => "Check for updates".to_owned(),
        };
        let _ = handles.updates.set_text(text);
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Some(icon) = crate::icons::tray_icon(&app, version.is_some()) {
            let _ = tray.set_icon(Some(icon));
        }
    }
    crate::timer::rerender(&app);
}

/// The background check found an update: bring a visible window to the
/// front so the banner is seen, or notify if PomoZen is hidden in the tray.
#[tauri::command]
pub fn announce_update(app: AppHandle, version: String) {
    let visible = app
        .get_webview_window(crate::windows::MAIN)
        .map(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false))
        .unwrap_or(false);
    if visible {
        crate::windows::show_main(&app);
    } else {
        crate::notify::send(
            &app,
            &format!("PomoZen v{} is available", version.trim_start_matches('v')),
            "Open PomoZen to see what's new and install it.",
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snap(intention: Option<&str>) -> TimerSnapshot {
        TimerSnapshot {
            mode: "pomodoro".into(),
            is_running: true,
            remaining: 754,
            total: 1500,
            color: None,
            count_up: false,
            overflow: false,
            elapsed: 0,
            intention: intention.map(Into::into),
        }
    }

    #[test]
    fn tooltip_shows_the_intention_on_a_second_line() {
        assert_eq!(tooltip(Some(&snap(None)), None), "12:34 · Focus");
        assert_eq!(
            tooltip(Some(&snap(Some("Write the intro"))), Some("1.5.0")),
            "12:34 · Focus\nWrite the intro\nUpdate available"
        );
    }

    #[test]
    fn long_intentions_are_truncated() {
        let long = "x".repeat(200);
        let text = tooltip(Some(&snap(Some(&long))), Some("1.5.0"));
        assert!(text.chars().count() < 127);
        assert!(text.contains('…'));
    }
}
