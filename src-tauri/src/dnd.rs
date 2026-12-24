//! "Do Not Disturb during focus" (opt-in).
//!
//! GNOME: turns off notification banners
//! (`org.gnome.desktop.notifications show-banners`) while a focus session
//! runs and puts the previous value back when it ends or the app quits. The
//! previous value is also written to a small file, so it is restored on the
//! next launch if PomoZen was killed mid-session.
//!
//! Windows has no public API for Focus Assist, so the option is not offered
//! there (`supported()` is false).

use std::sync::Mutex;

use tauri::{AppHandle, Manager};

use crate::state::DesktopState;

/// Banner setting saved when we changed it, `None` when we have not.
static SAVED: Mutex<Option<String>> = Mutex::new(None);

#[cfg(target_os = "linux")]
mod gnome {
    use std::process::{Command, Stdio};
    use std::sync::OnceLock;

    const SCHEMA: &str = "org.gnome.desktop.notifications";
    const KEY: &str = "show-banners";

    pub fn get() -> Option<String> {
        let out = Command::new("gsettings")
            .args(["get", SCHEMA, KEY])
            .stderr(Stdio::null())
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let value = String::from_utf8_lossy(&out.stdout).trim().to_owned();
        matches!(value.as_str(), "true" | "false").then_some(value)
    }

    pub fn set(value: &str) -> bool {
        Command::new("gsettings")
            .args(["set", SCHEMA, KEY, value])
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }

    pub fn available() -> bool {
        static AVAILABLE: OnceLock<bool> = OnceLock::new();
        *AVAILABLE.get_or_init(|| get().is_some())
    }
}

const RESTORE_FILE: &str = "dnd-restore";

/// Whether the toggle can work on this system.
pub fn supported() -> bool {
    #[cfg(target_os = "linux")]
    {
        gnome::available()
    }
    #[cfg(not(target_os = "linux"))]
    {
        false
    }
}

fn write_restore_file(app: &AppHandle, value: Option<&str>) {
    let Some(path) = crate::state::config_file(app, RESTORE_FILE) else {
        return;
    };
    match value {
        Some(value) => {
            if let Some(dir) = path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            // Atomic: a truncated restore file would leave banners disabled.
            let _ = crate::datastore::atomic_write(&path, value.as_bytes());
        }
        None => {
            let _ = std::fs::remove_file(path);
        }
    }
}

/// Apply or lift Do Not Disturb. `focus_running` is whether a focus session
/// is running now; the user's setting is checked here.
pub fn set_focus_active(app: &AppHandle, focus_running: bool) {
    let enabled = app
        .try_state::<DesktopState>()
        .map(|state| state.settings().focus_dnd)
        .unwrap_or(false);
    let want = focus_running && enabled && supported();

    let mut saved = SAVED.lock().unwrap_or_else(|e| e.into_inner());
    if want == saved.is_some() {
        return;
    }
    #[cfg(target_os = "linux")]
    {
        if want {
            if let Some(previous) = gnome::get() {
                if previous == "false" || gnome::set("false") {
                    write_restore_file(app, Some(&previous));
                    *saved = Some(previous);
                }
            }
        } else if let Some(previous) = saved.take() {
            gnome::set(&previous);
            write_restore_file(app, None);
        }
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (app, &mut saved);
    }
}

/// On quit: put the banner setting back.
pub fn restore(app: &AppHandle) {
    let mut saved = SAVED.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(previous) = saved.take() {
        #[cfg(target_os = "linux")]
        gnome::set(&previous);
        #[cfg(not(target_os = "linux"))]
        let _ = previous;
        write_restore_file(app, None);
    }
}

/// On launch: undo a change left behind by a crash.
pub fn restore_leftover(app: &AppHandle) {
    let Some(path) = crate::state::config_file(app, RESTORE_FILE) else {
        return;
    };
    let Ok(previous) = std::fs::read_to_string(&path) else {
        return;
    };
    #[cfg(target_os = "linux")]
    {
        let previous = previous.trim();
        if matches!(previous, "true" | "false") {
            gnome::set(previous);
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = previous;
    let _ = std::fs::remove_file(path);
}
