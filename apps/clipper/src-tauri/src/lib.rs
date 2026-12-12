mod commands;
pub mod ffmpeg;
mod labels;
pub mod library;
pub mod plan;
pub mod recorder;
pub mod session;
pub mod settings;
pub mod stats_api;

use std::path::PathBuf;
use std::sync::atomic::AtomicUsize;
use std::sync::{Arc, RwLock, mpsc};
use std::thread;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter as _, Manager as _, RunEvent, WebviewWindowBuilder, Wry};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::{GlobalShortcutExt as _, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt as _;
use tauri_plugin_updater::UpdaterExt as _;

use crate::ffmpeg::Ffmpeg;
use crate::labels::Labels;
use crate::session::{RecorderState, SessionContext, SessionEvent};
use crate::settings::Settings;
use crate::stats_api::client::Feed;
use crate::stats_api::config;

const MAIN_WINDOW: &str = "main";
const TRAY: &str = "tray";
const HIDDEN_FLAG: &str = "--hidden";

pub struct App {
    pub context: Arc<SessionContext>,
    pub labels: Arc<RwLock<Labels>>,
    pub labels_file: PathBuf,
    pub settings_file: PathBuf,
    pub tray_open: MenuItem<Wry>,
    pub tray_quit: MenuItem<Wry>,
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();

        return;
    }

    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == MAIN_WINDOW);

    if let Some(config) = config
        && let Err(error) =
            WebviewWindowBuilder::from_config(app, config).and_then(WebviewWindowBuilder::build)
    {
        eprintln!("could not open the window: {error}");
    }
}

fn parse_shortcut(shortcut: &str) -> anyhow::Result<Shortcut> {
    shortcut
        .parse()
        .map_err(|error| anyhow::anyhow!("{shortcut} is not a usable shortcut: {error}"))
}

/// Moves the clip shortcut to another key; the previous one stays when the new one is taken.
pub fn rebind_clip_shortcut(app: &AppHandle, previous: &str, next: &str) -> anyhow::Result<()> {
    if previous == next {
        return Ok(());
    }

    let shortcuts = app.global_shortcut();

    shortcuts
        .register(parse_shortcut(next)?)
        .map_err(|error| anyhow::anyhow!("{next} is already taken: {error}"))?;

    if let Ok(previous) = parse_shortcut(previous) {
        let _ = shortcuts.unregister(previous);
    }

    Ok(())
}

/// Installs a newer version when one is published, unless a match is being recorded.
fn update(app: AppHandle, context: Arc<SessionContext>) {
    tauri::async_runtime::spawn(async move {
        let update = match app.updater() {
            Ok(updater) => updater.check().await,
            Err(error) => Err(error),
        };

        match update {
            Ok(Some(update)) => {
                if *context.state.read().expect("state lock") == RecorderState::Recording {
                    return;
                }

                if let Err(error) = update.download_and_install(|_, _| {}, || {}).await {
                    eprintln!("could not install the update: {error}");
                }
            }
            Ok(None) => {}
            Err(error) => eprintln!("could not look for an update: {error}"),
        }
    });
}

/// Tells the player what the recorder did, in the window when they are looking at it and as a system notification otherwise.
fn report(app: &AppHandle, labels: &RwLock<Labels>, event: SessionEvent) {
    let watching = app
        .get_webview_window(MAIN_WINDOW)
        .is_some_and(|window| window.is_focused().unwrap_or(false));

    let notify = |title: &str, body: &str| {
        if !watching {
            let _ = app.notification().builder().title(title).body(body).show();
        }
    };

    let labels = labels.read().expect("labels lock").clone();

    match event {
        SessionEvent::ClipsSaved(count) => {
            let _ = app.emit("clips-changed", ());

            notify(
                "sarpbc.org Clipper",
                &labels.clips_ready.replace("{count}", &count.to_string()),
            );
        }
        SessionEvent::RecordingFailed(detail) => {
            eprintln!("could not record the match: {detail}");

            let _ = app.emit("recording-failed", &detail);

            notify(&labels.recording_failed, &detail);
        }
        SessionEvent::SavingFailed(detail) => {
            eprintln!("could not save the clips: {detail}");

            let _ = app.emit("saving-failed", &detail);

            notify(&labels.saving_failed, &detail);
        }
        SessionEvent::StatusChanged => {
            let _ = app.emit("status-changed", ());
        }
    }
}

fn set_up(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    let paths = app.path();
    let labels_file = paths.app_config_dir()?.join("labels.json");
    let labels = Arc::new(RwLock::new(Labels::load(&labels_file)));
    let settings_file = paths.app_config_dir()?.join("settings.json");
    let settings = Settings::load(&settings_file, paths.video_dir()?.join("sarpbc Clipper"));
    let stats_api_config = config::config_path(&paths.document_dir()?);

    let clip_shortcut = settings.clip_shortcut.clone();

    app.asset_protocol_scope()
        .allow_directory(&settings.library_dir, true)?;

    if let Err(error) = config::enable(&stats_api_config) {
        eprintln!("could not switch the Stats API on: {error:#}");
    }

    let notify_handle = handle.clone();
    let notify_labels = Arc::clone(&labels);

    let context = Arc::new(SessionContext {
        ffmpeg: Arc::new(Ffmpeg::beside_executable()?),
        notify: Box::new(move |event| report(&notify_handle, &notify_labels, event)),
        saving: AtomicUsize::new(0),
        settings: RwLock::new(settings),
        state: RwLock::new(RecorderState::WaitingForGame),
    });

    let (feed, events) = mpsc::channel();
    let port_config = stats_api_config.clone();
    let session_context = Arc::clone(&context);

    let clip_requests = feed.clone();

    stats_api::client::listen(move || config::read_enabled_port(&port_config), feed);
    thread::spawn(move || session::run(events, session_context));

    handle.plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |_app, _shortcut, event| {
                if event.state() == ShortcutState::Pressed {
                    let _ = clip_requests.send(Feed::ClipRequested);
                }
            })
            .build(),
    )?;

    if let Err(error) = rebind_clip_shortcut(&handle, "", &clip_shortcut) {
        eprintln!("could not reserve the clip shortcut: {error:#}");
    }

    handle.plugin(tauri_plugin_updater::Builder::new().build())?;
    update(handle.clone(), Arc::clone(&context));

    let (open_label, quit_label) = {
        let labels = labels.read().expect("labels lock");

        (labels.tray_open.clone(), labels.tray_quit.clone())
    };
    let tray_open = MenuItem::with_id(app, "open", open_label, true, None::<&str>)?;
    let tray_quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .menu(&Menu::with_items(app, &[&tray_open, &tray_quit])?)
        .show_menu_on_left_click(false)
        .tooltip("sarpbc.org Clipper")
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }

    tray.build(app)?;

    app.manage(App {
        context,
        labels,
        labels_file,
        settings_file,
        tray_open,
        tray_quit,
    });

    // WARNING: started with Windows, the application stays in the tray; its window only opens on request.
    if !std::env::args().any(|argument| argument == HIDDEN_FLAG) {
        show_main_window(&handle);
    }

    Ok(())
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(
            |app, _arguments, _directory| show_main_window(app),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN_FLAG]),
        ))
        .setup(set_up)
        .invoke_handler(tauri::generate_handler![
            commands::copy_file,
            commands::delete_clip,
            commands::export_clip,
            commands::export_montage,
            commands::get_settings,
            commands::get_status,
            commands::list_clips,
            commands::localize,
            commands::save_settings,
        ])
        .build(tauri::generate_context!())
        .expect("the application starts");

    // WARNING: closing the window must not quit: the recorder lives in the tray, and only its Quit item passes an exit code.
    app.run(|_app, event| {
        if let RunEvent::ExitRequested {
            api, code: None, ..
        } = event
        {
            api.prevent_exit();
        }
    });
}
