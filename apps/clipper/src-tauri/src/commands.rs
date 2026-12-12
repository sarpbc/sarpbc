use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::time::{SystemTime, UNIX_EPOCH};

use clipboard_win::formats::FileList;
use clipboard_win::{Clipboard, Setter as _};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter as _, Manager as _, State};

use crate::App;
use crate::ffmpeg::{ExportFormat, ExportJob, MontageJob};
use crate::labels::Labels;
use crate::library::{ClipEntry, Library};
use crate::recorder::find_game_window;
use crate::session::RecorderState;
use crate::settings::Settings;

type CommandResult<T> = Result<T, String>;

fn message(error: anyhow::Error) -> String {
    format!("{error:#}")
}

fn library(app: &App) -> anyhow::Result<Library> {
    Library::open(
        &app.context
            .settings
            .read()
            .expect("settings lock")
            .library_dir,
    )
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    game_running: bool,
    recorder: RecorderState,
    saving: bool,
}

#[tauri::command]
pub fn get_status(app: State<App>) -> Status {
    Status {
        game_running: find_game_window().is_some(),
        recorder: *app.context.state.read().expect("state lock"),
        saving: app.context.saving.load(Ordering::Relaxed) > 0,
    }
}

#[tauri::command]
pub fn get_settings(app: State<App>) -> Settings {
    app.context.settings.read().expect("settings lock").clone()
}

#[tauri::command]
pub fn save_settings(handle: AppHandle, app: State<App>, settings: Settings) -> CommandResult<()> {
    Library::open(&settings.library_dir).map_err(message)?;
    handle
        .asset_protocol_scope()
        .allow_directory(&settings.library_dir, true)
        .map_err(|error| error.to_string())?;
    crate::rebind_clip_shortcut(
        &handle,
        &app.context
            .settings
            .read()
            .expect("settings lock")
            .clip_shortcut,
        &settings.clip_shortcut,
    )
    .map_err(message)?;
    settings.save(&app.settings_file).map_err(message)?;

    *app.context.settings.write().expect("settings lock") = settings;

    Ok(())
}

#[tauri::command(async)]
pub fn list_clips(app: State<App>) -> CommandResult<Vec<ClipEntry>> {
    library(&app)
        .and_then(|library| library.list())
        .map_err(message)
}

#[tauri::command(async)]
pub fn delete_clip(app: State<App>, id: String) -> CommandResult<()> {
    library(&app)
        .and_then(|library| library.delete(&id))
        .map_err(message)
}

/// Hands over the wording of the tray and the notifications, kept for the next start without a window.
#[tauri::command]
pub fn localize(app: State<App>, labels: Labels) -> CommandResult<()> {
    app.tray_open
        .set_text(&labels.tray_open)
        .and_then(|()| app.tray_quit.set_text(&labels.tray_quit))
        .map_err(|error| error.to_string())?;
    labels.save(&app.labels_file).map_err(message)?;

    *app.labels.write().expect("labels lock") = labels;

    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    clip_id: String,
    end: f64,
    /// Shown in the name of the exported file.
    file_label: String,
    format: ExportFormat,
    start: f64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportProgress<'a> {
    clip_id: &'a str,
    ratio: f64,
}

/// Names the exported file after its label.
fn output_path(library: &Library, file_label: &str) -> anyhow::Result<PathBuf> {
    let exports = library.exports_directory()?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());

    let label: String = file_label
        .chars()
        .map(|character| {
            if character.is_alphanumeric() || character == '-' {
                character
            } else {
                '_'
            }
        })
        .take(60)
        .collect();

    Ok(exports.join(format!("{label}-{stamp}.mp4")))
}

fn export(handle: &AppHandle, app: &App, request: &ExportRequest) -> anyhow::Result<String> {
    let library = library(app)?;
    let entry = library.entry(&request.clip_id)?;
    let output = output_path(&library, &request.file_label)?;
    let start = request.start.clamp(0.0, entry.clip.duration);
    let end = request.end.clamp(start, entry.clip.duration);

    app.context.ffmpeg.export(
        &ExportJob {
            duration: end - start,
            format: request.format,
            output: &output,
            source: &entry.video_path,
            start,
        },
        |ratio| {
            let _ = handle.emit(
                "export-progress",
                ExportProgress {
                    clip_id: &request.clip_id,
                    ratio,
                },
            );
        },
    )?;

    Ok(output.to_string_lossy().into_owned())
}

/// Renders a clip for a platform and returns the path of the exported file.
#[tauri::command(async)]
pub fn export_clip(handle: AppHandle, request: ExportRequest) -> CommandResult<String> {
    export(&handle, &handle.state::<App>(), &request).map_err(message)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MontageRequest {
    /// In the order they play.
    clip_ids: Vec<String>,
    /// Shown in the name of the exported file.
    file_label: String,
}

fn montage(handle: &AppHandle, app: &App, request: &MontageRequest) -> anyhow::Result<String> {
    let library = library(app)?;
    let entries = request
        .clip_ids
        .iter()
        .map(|id| library.entry(id))
        .collect::<anyhow::Result<Vec<_>>>()?;
    let sources: Vec<PathBuf> = entries
        .iter()
        .map(|entry| entry.video_path.clone())
        .collect();
    let output = output_path(&library, &request.file_label)?;

    app.context.ffmpeg.montage(
        &MontageJob {
            duration: entries.iter().map(|entry| entry.clip.duration).sum(),
            output: &output,
            sources: &sources,
        },
        |ratio| {
            let _ = handle.emit("montage-progress", ratio);
        },
    )?;

    Ok(output.to_string_lossy().into_owned())
}

/// Joins clips in one video and returns the path of the exported file.
#[tauri::command(async)]
pub fn export_montage(handle: AppHandle, request: MontageRequest) -> CommandResult<String> {
    montage(&handle, &handle.state::<App>(), &request).map_err(message)
}

/// Puts a video on the clipboard as a file, ready to paste in a chat or a folder.
#[tauri::command]
pub fn copy_file(path: String) -> CommandResult<()> {
    let _clipboard = Clipboard::new_attempts(10).map_err(|error| error.to_string())?;

    clipboard_win::empty()
        .and_then(|()| FileList.write_clipboard(&[path]))
        .map_err(|error| error.to_string())
}
