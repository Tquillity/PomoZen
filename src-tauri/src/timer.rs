//! Authoritative session deadline.
//!
//! The webview's timer can be throttled while the window is hidden in the
//! tray, so Rust keeps its own copy of the running session's deadline. A
//! light thread wakes up once per second to refresh the tray tooltip, the
//! taskbar progress and the mini window, and when the deadline passes it
//! shows the native notification and tells the main webview the session is
//! complete. Everything is computed from the wall clock, so a deadline that
//! passes while the computer sleeps fires right after resume.

use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::state::DesktopState;
use crate::{notify, tray};

/// Timer state pushed by the main window whenever it changes.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSync {
    pub mode: String,
    pub is_running: bool,
    /// Unix time in milliseconds at which the running session ends.
    pub end_at: Option<f64>,
    /// Remaining seconds (used while paused).
    pub time_left: u64,
    /// Full session length in seconds.
    pub total: u64,
    pub color: Option<String>,
    pub notify: bool,
    pub notification_title: String,
    pub notification_body: String,
}

/// What the tray, taskbar and mini window display.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub mode: String,
    pub is_running: bool,
    pub remaining: u64,
    pub total: u64,
    pub color: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CompletePayload {
    mode: String,
    end_at: f64,
}

#[derive(Default)]
pub struct TimerState {
    sync: Option<TimerSync>,
    generation: u64,
    /// Deadline that has already been announced, so it fires only once.
    fired_end_at: Option<f64>,
}

fn now_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as f64)
        .unwrap_or(0.0)
}

fn remaining_secs(end_at: f64, now: f64) -> u64 {
    let left = end_at - now;
    if left <= 0.0 {
        0
    } else {
        (left / 1000.0).ceil() as u64
    }
}

fn snapshot(sync: &TimerSync, now: f64) -> TimerSnapshot {
    let remaining = match (sync.is_running, sync.end_at) {
        (true, Some(end)) => remaining_secs(end, now),
        _ => sync.time_left,
    };
    TimerSnapshot {
        mode: sync.mode.clone(),
        is_running: sync.is_running,
        remaining,
        total: sync.total,
        color: sync.color.clone(),
    }
}

pub fn mode_label(mode: &str) -> &'static str {
    match mode {
        "short" => "Short Break",
        "long" => "Long Break",
        _ => "Focus",
    }
}

pub fn format_clock(secs: u64) -> String {
    format!("{:02}:{:02}", secs / 60, secs % 60)
}

/// Push a snapshot to the tray, the taskbar and the mini window.
fn render(app: &AppHandle, snap: &TimerSnapshot) {
    tray::update(app, snap);

    if let Some(window) = app.get_webview_window("main") {
        let elapsed = snap.total.saturating_sub(snap.remaining);
        let progress = (elapsed * 100)
            .checked_div(snap.total)
            .unwrap_or(0)
            .min(100);
        let state = if snap.is_running {
            ProgressBarState {
                status: Some(ProgressBarStatus::Normal),
                progress: Some(progress),
            }
        } else if elapsed > 0 && snap.remaining > 0 {
            ProgressBarState {
                status: Some(ProgressBarStatus::Paused),
                progress: Some(progress),
            }
        } else {
            ProgressBarState {
                status: Some(ProgressBarStatus::None),
                progress: None,
            }
        };
        let _ = window.set_progress_bar(state);
    }

    let _ = app.emit_to("mini", "timer://state", snap);
}

fn announce(app: &AppHandle, sync: &TimerSync, end_at: f64, emit_complete: bool) {
    if sync.notify {
        notify::send(app, &sync.notification_title, &sync.notification_body);
    }
    if emit_complete {
        let _ = app.emit_to(
            "main",
            "timer://complete",
            CompletePayload {
                mode: sync.mode.clone(),
                end_at,
            },
        );
    }
}

fn spawn_ticker(app: AppHandle, generation: u64) {
    thread::spawn(move || loop {
        let state = app.state::<DesktopState>();
        let (sync, end_at) = {
            let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
            if timer.generation != generation {
                return;
            }
            match timer.sync.clone() {
                Some(sync) if sync.is_running => match sync.end_at {
                    Some(end) => (sync, end),
                    None => return,
                },
                _ => return,
            }
        };

        let now = now_ms();
        if end_at <= now {
            let should_fire = {
                let mut timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
                let fire = timer.generation == generation && timer.fired_end_at != Some(end_at);
                if fire {
                    timer.fired_end_at = Some(end_at);
                }
                fire
            };
            if should_fire {
                render(app.app_handle(), &snapshot(&sync, now));
                announce(app.app_handle(), &sync, end_at, true);
            }
            return;
        }

        render(app.app_handle(), &snapshot(&sync, now));

        // Wake up right after the next whole-second boundary, never sleeping
        // longer than a second so suspend/resume is noticed promptly.
        let until_next = ((end_at - now) as u64).saturating_sub(1) % 1000 + 20;
        thread::sleep(Duration::from_millis(until_next.clamp(50, 1000)));
    });
}

/// Called by the main window whenever the session starts, pauses, resets,
/// changes mode or its settings change.
#[tauri::command]
pub fn sync_timer(app: AppHandle, state: State<'_, DesktopState>, payload: TimerSync) {
    let now = now_ms();
    let (late, generation) = {
        let mut timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());

        // The JS timer may finish a hair before the Rust deadline and move on
        // to the next session. Announce the old session now so its
        // notification is not lost.
        let mut late = None;
        if let Some(prev) = timer.sync.as_ref() {
            if let (true, Some(end)) = (prev.is_running, prev.end_at) {
                if end <= now + 1500.0
                    && timer.fired_end_at != Some(end)
                    && prev.mode != payload.mode
                {
                    late = Some((prev.clone(), end));
                }
            }
        }
        if let Some((_, end)) = late.as_ref() {
            timer.fired_end_at = Some(*end);
        }

        timer.generation = timer.generation.wrapping_add(1);
        timer.sync = Some(payload.clone());
        (late, timer.generation)
    };

    if let Some((prev, end)) = late {
        announce(&app, &prev, end, false);
    }

    render(&app, &snapshot(&payload, now));

    if payload.is_running && payload.end_at.is_some() {
        spawn_ticker(app, generation);
    }
}

/// Current snapshot, used by the mini window when it opens.
#[tauri::command]
pub fn get_timer_state(state: State<'_, DesktopState>) -> Option<TimerSnapshot> {
    let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
    timer.sync.as_ref().map(|sync| snapshot(sync, now_ms()))
}
