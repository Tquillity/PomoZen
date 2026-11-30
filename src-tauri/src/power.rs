//! Very small suspend/resume detector: a thread that sleeps a few seconds at
//! a time and notices when much more wall-clock time has passed than it slept.

use std::thread;
use std::time::{Duration, SystemTime};

use tauri::{AppHandle, Emitter};

const STEP: Duration = Duration::from_secs(5);
const GAP: Duration = Duration::from_secs(20);

pub fn watch_resume(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let mut last = SystemTime::now();
        loop {
            thread::sleep(STEP);
            let now = SystemTime::now();
            let slept = now.duration_since(last).unwrap_or_default();
            if slept > GAP {
                let _ = app.emit_to("main", "system://resume", ());
            }
            last = now;
        }
    });
}
