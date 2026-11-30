//! System tray icon with timer controls and a live countdown tooltip.

use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

use crate::actions;
use crate::timer::{format_clock, mode_label, TimerSnapshot};

const TRAY_ID: &str = "main";

pub struct TrayHandles {
    toggle: MenuItem<tauri::Wry>,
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
        last_running: Mutex::new(None),
    });
    Ok(())
}

pub fn update(app: &AppHandle, snap: &TimerSnapshot) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    let mut text = format!(
        "{} · {}",
        format_clock(snap.remaining),
        mode_label(&snap.mode)
    );
    if !snap.is_running {
        text.push_str(" (paused)");
    }
    let _ = tray.set_tooltip(Some(&text));
    // GNOME/KDE app indicators ignore tooltips but can show a label.
    #[cfg(target_os = "linux")]
    {
        let label = if snap.is_running {
            format_clock(snap.remaining)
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
