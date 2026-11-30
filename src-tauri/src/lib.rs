mod actions;
mod commands;
mod datastore;
mod dnd;
mod icons;
mod idle;
mod notify;
mod power;
mod release_notes;
mod shortcuts;
mod state;
mod timer;
mod tray;
mod windows;

use std::sync::atomic::Ordering;

use tauri::{Manager, WindowEvent};
use tauri_plugin_window_state::StateFlags;

use state::DesktopState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let start_hidden = std::env::args().any(|arg| arg == "--minimized");

    tauri::Builder::default()
        // Launching PomoZen a second time focuses the running window instead
        // of starting a second timer with its own copy of the state. Flags
        // such as `--toggle` are forwarded to the running app.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            actions::handle_second_instance(app, &args);
        }))
        // Remembers window size and position between launches. Visibility is
        // left to us so the window can start hidden in the tray.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        // Signed auto-updates from GitHub Releases, and relaunch after install.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(shortcuts::plugin())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            let handle = app.handle().clone();
            let settings = state::load_settings(&handle);
            app.manage(DesktopState::new(settings, start_hidden));

            match tray::create(&handle) {
                Ok(()) => app
                    .state::<DesktopState>()
                    .tray_ready
                    .store(true, Ordering::SeqCst),
                Err(err) => eprintln!("PomoZen: tray icon unavailable: {err}"),
            }

            shortcuts::register(&handle);
            power::watch_resume(&handle);
            idle::watch(&handle);
            dnd::restore_leftover(&handle);
            windows::schedule_show_fallback(&handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != windows::MAIN {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    let state = window.state::<DesktopState>();
                    let keep_running = !state.quitting.load(Ordering::SeqCst)
                        && state.tray_ready.load(Ordering::SeqCst)
                        && state.settings().close_to_tray;
                    if keep_running {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
                // Closing the main window for real ends the app (and the mini
                // window with it).
                WindowEvent::Destroyed => window.app_handle().exit(0),
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            timer::sync_timer,
            timer::get_timer_state,
            windows::frontend_ready,
            actions::desktop_action,
            commands::get_desktop_settings,
            commands::set_close_to_tray,
            commands::set_idle_pause,
            commands::set_focus_dnd,
            notify::show_notification,
            release_notes::fetch_release_notes,
            tray::set_update_available,
            tray::announce_update,
            commands::set_autostart,
            commands::open_external,
            commands::save_text_file,
            datastore::datastore_read_all,
            datastore::datastore_write,
            datastore::datastore_remove,
            datastore::backup_write,
            datastore::backup_list,
            datastore::backup_read,
            datastore::open_backups_folder,
        ])
        .build(tauri::generate_context!())
        .expect("error while building PomoZen")
        .run(|app, event| {
            // Put the notification banner setting back however we exit.
            if let tauri::RunEvent::Exit = event {
                dnd::restore(app);
            }
        });
}
