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

use crate::notify::NotifyAction;
use crate::state::DesktopState;
use crate::{dnd, icons, notify, tray};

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
    /// Count-up anchor (Unix ms) while Flow or overflow is running.
    #[serde(default)]
    pub count_up_since: Option<f64>,
    /// Elapsed seconds of a paused Flow session.
    #[serde(default)]
    pub count_up_seconds: u64,
    /// A finished pomodoro counting past 00:00.
    #[serde(default)]
    pub overflow: bool,
    /// The intention of the current focus session, if any.
    #[serde(default)]
    pub intention: Option<String>,
    /// Buttons offered on the session-end notification.
    #[serde(default)]
    pub actions: Vec<NotifyAction>,
}

impl TimerSync {
    fn counts_up(&self) -> bool {
        self.overflow || self.mode == "flow"
    }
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
    /// Flow or overflow: `elapsed` is shown instead of `remaining`.
    pub count_up: bool,
    pub overflow: bool,
    pub elapsed: u64,
    pub intention: Option<String>,
}

impl TimerSnapshot {
    /// "12:34", or "+03:12" while overflowing.
    pub fn clock(&self) -> String {
        if self.overflow {
            format!("+{}", format_clock(self.elapsed))
        } else if self.count_up {
            format_clock(self.elapsed)
        } else {
            format_clock(self.remaining)
        }
    }

    pub fn label(&self) -> &'static str {
        if self.overflow {
            "Overflow"
        } else {
            mode_label(&self.mode)
        }
    }

    /// A session has started and is not finished (running or paused).
    fn in_progress(&self) -> bool {
        self.is_running
            || if self.count_up {
                self.elapsed > 0
            } else {
                self.remaining > 0 && self.remaining < self.total
            }
    }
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

fn elapsed_secs(since: f64, now: f64) -> u64 {
    let gone = now - since;
    if gone <= 0.0 {
        0
    } else {
        (gone / 1000.0).floor() as u64
    }
}

fn snapshot(sync: &TimerSync, now: f64) -> TimerSnapshot {
    let count_up = sync.counts_up();
    let (remaining, elapsed) = if count_up {
        let elapsed = match (sync.is_running, sync.count_up_since) {
            (true, Some(since)) => elapsed_secs(since, now),
            _ => sync.count_up_seconds,
        };
        (0, elapsed)
    } else {
        let remaining = match (sync.is_running, sync.end_at) {
            (true, Some(end)) => remaining_secs(end, now),
            _ => sync.time_left,
        };
        (remaining, 0)
    };
    TimerSnapshot {
        mode: sync.mode.clone(),
        is_running: sync.is_running,
        remaining,
        total: sync.total,
        color: sync.color.clone(),
        count_up,
        overflow: sync.overflow,
        elapsed,
        intention: sync.intention.clone().filter(|i| !i.trim().is_empty()),
    }
}

pub fn mode_label(mode: &str) -> &'static str {
    match mode {
        "short" => "Short Break",
        "long" => "Long Break",
        "flow" => "Flow",
        _ => "Focus",
    }
}

pub fn is_focus_mode(mode: &str) -> bool {
    mode == "pomodoro" || mode == "flow"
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
        let state = if snap.count_up {
            // No end to measure progress against.
            ProgressBarState {
                status: Some(if snap.is_running {
                    ProgressBarStatus::Indeterminate
                } else if snap.elapsed > 0 {
                    ProgressBarStatus::Paused
                } else {
                    ProgressBarStatus::None
                }),
                progress: (!snap.is_running && snap.elapsed > 0).then_some(100),
            }
        } else if snap.is_running {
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

    icons::set_overlay(app, &snap.mode, snap.color.as_deref(), snap.in_progress());

    let _ = app.emit_to("mini", "timer://state", snap);
}

/// Re-render the current state (e.g. after the update badge changed).
pub fn rerender(app: &AppHandle) {
    let snap = {
        let state = app.state::<DesktopState>();
        let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
        timer.sync.as_ref().map(|sync| snapshot(sync, now_ms()))
    };
    match snap {
        Some(snap) => render(app, &snap),
        None => tray::update_idle(app),
    }
}

fn announce(app: &AppHandle, sync: &TimerSync, end_at: f64, emit_complete: bool) {
    // A focus session just ended: let the notification through.
    if is_focus_mode(&sync.mode) && !sync.overflow {
        dnd::set_focus_active(app, false);
    }
    if sync.notify {
        notify::send_with_actions(
            app,
            &sync.notification_title,
            &sync.notification_body,
            &sync.actions,
        );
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
        let sync = {
            let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
            if timer.generation != generation {
                return;
            }
            match timer.sync.clone() {
                Some(sync) if sync.is_running => sync,
                _ => return,
            }
        };

        let now = now_ms();
        if let Some(end_at) = sync.end_at.filter(|end| *end <= now) {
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
        }

        // Flow and overflow keep counting up; a countdown is done at 00:00.
        let anchor = match (sync.count_up_since, sync.end_at) {
            (Some(since), _) if sync.counts_up() => since,
            (_, Some(end)) if end > now => end,
            _ => return,
        };

        render(app.app_handle(), &snapshot(&sync, now));

        // Wake up right after the next whole-second boundary, never sleeping
        // longer than a second so suspend/resume is noticed promptly.
        let until_next = ((anchor - now).abs() as u64).saturating_sub(1) % 1000 + 20;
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

    // Do Not Disturb follows a running (not overflowing) focus session.
    dnd::set_focus_active(
        &app,
        payload.is_running && is_focus_mode(&payload.mode) && !payload.overflow,
    );

    render(&app, &snapshot(&payload, now));

    if payload.is_running && (payload.end_at.is_some() || payload.count_up_since.is_some()) {
        spawn_ticker(app, generation);
    }
}

/// Current snapshot (also used by the idle watcher).
pub fn current(app: &AppHandle) -> Option<TimerSnapshot> {
    let state = app.state::<DesktopState>();
    let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
    timer.sync.as_ref().map(|sync| snapshot(sync, now_ms()))
}

/// Current snapshot, used by the mini window when it opens.
#[tauri::command]
pub fn get_timer_state(state: State<'_, DesktopState>) -> Option<TimerSnapshot> {
    let timer = state.timer.lock().unwrap_or_else(|e| e.into_inner());
    timer.sync.as_ref().map(|sync| snapshot(sync, now_ms()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sync(mode: &str) -> TimerSync {
        TimerSync {
            mode: mode.into(),
            is_running: true,
            end_at: None,
            time_left: 0,
            total: 1500,
            color: None,
            notify: false,
            notification_title: String::new(),
            notification_body: String::new(),
            count_up_since: None,
            count_up_seconds: 0,
            overflow: false,
            intention: None,
            actions: Vec::new(),
        }
    }

    #[test]
    fn counts_down_from_the_deadline() {
        let mut s = sync("pomodoro");
        s.end_at = Some(100_000.0);
        let snap = snapshot(&s, 40_000.0);
        assert_eq!(snap.clock(), "01:00");
        assert_eq!(snap.label(), "Focus");
    }

    #[test]
    fn flow_counts_up_from_its_start() {
        let mut s = sync("flow");
        s.count_up_since = Some(1_000.0);
        let snap = snapshot(&s, 1_000.0 + 754_400.0);
        assert_eq!(snap.clock(), "12:34");
        assert_eq!(snap.label(), "Flow");
        assert!(snap.count_up);
    }

    #[test]
    fn paused_flow_shows_the_stored_elapsed_time() {
        let mut s = sync("flow");
        s.is_running = false;
        s.count_up_seconds = 65;
        assert_eq!(snapshot(&s, 9e9).clock(), "01:05");
    }

    #[test]
    fn overflow_shows_a_plus_sign() {
        let mut s = sync("pomodoro");
        s.overflow = true;
        s.end_at = Some(5_000.0);
        s.count_up_since = Some(5_000.0);
        s.intention = Some("Write the report".into());
        let snap = snapshot(&s, 5_000.0 + 192_000.0);
        assert_eq!(snap.clock(), "+03:12");
        assert_eq!(snap.label(), "Overflow");
        assert_eq!(snap.intention.as_deref(), Some("Write the report"));
    }
}
