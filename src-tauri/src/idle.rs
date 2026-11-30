//! Idle auto-pause (opt-in): when there has been no keyboard or mouse input
//! for the configured number of minutes during a running focus session, the
//! main window is asked to pause it and a notification explains why.
//!
//! - Windows: `GetLastInputInfo`.
//! - Linux: GNOME's `org.gnome.Mutter.IdleMonitor.GetIdletime`, then the
//!   freedesktop `org.freedesktop.ScreenSaver.GetSessionIdleTime` (KDE) over
//!   DBus. If neither answers, the feature does nothing.

use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::state::DesktopState;
use crate::timer;

pub const DEFAULT_MINUTES: u32 = 5;
pub const MIN_MINUTES: u32 = 1;
pub const MAX_MINUTES: u32 = 60;
const POLL: Duration = Duration::from_secs(15);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct IdlePayload {
    idle_seconds: u64,
}

#[cfg(windows)]
mod source {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

    pub struct IdleSource;

    impl IdleSource {
        pub fn new() -> Self {
            Self
        }

        pub fn idle_ms(&mut self) -> Option<u64> {
            let mut info = LASTINPUTINFO {
                cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            // SAFETY: `info` is a valid, correctly sized LASTINPUTINFO.
            let ok = unsafe { GetLastInputInfo(&mut info) } != 0;
            if !ok {
                return None;
            }
            // SAFETY: no arguments; wraps every ~49 days like dwTime does.
            let now = unsafe { GetTickCount() };
            Some(u64::from(now.wrapping_sub(info.dwTime)))
        }
    }
}

#[cfg(target_os = "linux")]
mod source {
    #[derive(Default)]
    pub struct IdleSource {
        connection: Option<zbus::Connection>,
        /// Neither DBus service answered: stop asking.
        unavailable: bool,
    }

    async fn query(connection: &zbus::Connection) -> Option<u64> {
        if let Ok(reply) = connection
            .call_method(
                Some("org.gnome.Mutter.IdleMonitor"),
                "/org/gnome/Mutter/IdleMonitor/Core",
                Some("org.gnome.Mutter.IdleMonitor"),
                "GetIdletime",
                &(),
            )
            .await
        {
            if let Ok(ms) = reply.body().deserialize::<u64>() {
                return Some(ms);
            }
        }
        // KDE Plasma (seconds).
        let reply = connection
            .call_method(
                Some("org.freedesktop.ScreenSaver"),
                "/org/freedesktop/ScreenSaver",
                Some("org.freedesktop.ScreenSaver"),
                "GetSessionIdleTime",
                &(),
            )
            .await
            .ok()?;
        reply
            .body()
            .deserialize::<u32>()
            .ok()
            .map(|secs| u64::from(secs) * 1000)
    }

    impl IdleSource {
        pub fn new() -> Self {
            Self::default()
        }

        pub fn idle_ms(&mut self) -> Option<u64> {
            if self.unavailable {
                return None;
            }
            let existing = self.connection.clone();
            let (connection, idle) = zbus::block_on(async move {
                let connection = match existing {
                    Some(c) => c,
                    None => zbus::Connection::session().await.ok()?,
                };
                let idle = query(&connection).await;
                Some((connection, idle))
            })?;
            if idle.is_none() && self.connection.is_none() {
                self.unavailable = true;
            }
            self.connection = Some(connection);
            idle
        }
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
mod source {
    pub struct IdleSource;

    impl IdleSource {
        pub fn new() -> Self {
            Self
        }

        pub fn idle_ms(&mut self) -> Option<u64> {
            None
        }
    }
}

pub fn clamp_minutes(minutes: u32) -> u32 {
    minutes.clamp(MIN_MINUTES, MAX_MINUTES)
}

pub fn watch(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let mut source = source::IdleSource::new();
        // Fire once per away period, not every poll.
        let mut fired = false;
        loop {
            thread::sleep(POLL);
            let settings = app.state::<DesktopState>().settings();
            if !settings.idle_pause {
                fired = false;
                continue;
            }
            let focus_running = timer::current(&app)
                .map(|snap| snap.is_running && timer::is_focus_mode(&snap.mode) && !snap.overflow)
                .unwrap_or(false);
            if !focus_running {
                continue;
            }
            let Some(idle_ms) = source.idle_ms() else {
                continue;
            };
            let threshold_ms = u64::from(clamp_minutes(settings.idle_minutes)) * 60_000;
            if idle_ms < threshold_ms {
                fired = false;
                continue;
            }
            if fired {
                continue;
            }
            fired = true;
            let _ = app.emit_to(
                crate::windows::MAIN,
                "idle://pause",
                IdlePayload {
                    idle_seconds: idle_ms / 1000,
                },
            );
            crate::notify::send(
                &app,
                "Paused while you were away",
                "PomoZen paused your focus session. Press Start when you are back.",
            );
        }
    });
}
