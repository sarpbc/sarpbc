use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context as _, Result, ensure};
use serde::{Deserialize, Serialize};

use crate::plan::ClipMoment;
use crate::stats_api::message::Queue;

const RECORDINGS: &str = ".recording";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub arena: String,
    pub clock_seconds: u32,
    /// Milliseconds since the Unix epoch.
    pub created_at: u64,
    pub duration: f64,
    /// The score when the recording of the match stopped.
    pub final_score: [u32; 2],
    pub id: String,
    pub interest: u8,
    /// The player the clips were made for, when the game told.
    pub local_player: Option<String>,
    /// The team of the player the clips were made for, when the game told.
    pub local_team: Option<u8>,
    /// Shared by the clips of one match.
    pub match_id: String,
    pub moments: Vec<ClipMoment>,
    pub overtime: bool,
    pub queue: Queue,
    pub score: [u32; 2],
    pub team_names: [String; 2],
    /// Players on the fuller team: 2 for a 2v2.
    pub team_size: usize,
}

/// A clip as the interface needs it, with the files it plays.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipEntry {
    #[serde(flatten)]
    pub clip: Clip,
    pub thumbnail_path: PathBuf,
    pub video_path: PathBuf,
}

/// The clips folder: each clip is an MP4, a JPEG thumbnail and a JSON description sharing one id.
pub struct Library {
    directory: PathBuf,
}

impl Library {
    pub fn open(directory: &Path) -> Result<Self> {
        fs::create_dir_all(directory).context("creating the clips folder")?;

        Ok(Self {
            directory: directory.to_path_buf(),
        })
    }

    fn file(&self, id: &str, extension: &str) -> PathBuf {
        self.directory.join(format!("{id}.{extension}"))
    }

    pub fn video_path(&self, id: &str) -> PathBuf {
        self.file(id, "mp4")
    }

    pub fn thumbnail_path(&self, id: &str) -> PathBuf {
        self.file(id, "jpg")
    }

    fn subdirectory(&self, name: &str) -> Result<PathBuf> {
        let directory = self.directory.join(name);

        fs::create_dir_all(&directory)
            .with_context(|| format!("creating {}", directory.display()))?;

        Ok(directory)
    }

    pub fn exports_directory(&self) -> Result<PathBuf> {
        self.subdirectory("exports")
    }

    /// Where a match is recorded before its clips are cut out; nothing in it outlives a match.
    pub fn recordings_directory(&self) -> Result<PathBuf> {
        self.subdirectory(RECORDINGS)
    }

    /// Removes the recordings a crash or a forced quit left behind.
    pub fn clear_recordings(&self) {
        let _ = fs::remove_dir_all(self.directory.join(RECORDINGS));
    }

    pub fn save(&self, clip: &Clip) -> Result<()> {
        fs::write(
            self.file(&clip.id, "json"),
            serde_json::to_string_pretty(clip)?,
        )
        .context("writing the clip description")
    }

    pub fn entry(&self, id: &str) -> Result<ClipEntry> {
        ensure!(
            id.chars()
                .all(|character| character.is_ascii_alphanumeric() || character == '-'),
            "invalid clip id"
        );

        let clip: Clip = serde_json::from_str(
            &fs::read_to_string(self.file(id, "json")).context("reading the clip")?,
        )?;

        Ok(ClipEntry {
            thumbnail_path: self.thumbnail_path(id),
            video_path: self.video_path(id),
            clip,
        })
    }

    /// Every clip, newest first.
    pub fn list(&self) -> Result<Vec<ClipEntry>> {
        let files: Vec<PathBuf> = fs::read_dir(&self.directory)
            .context("reading the clips folder")?
            .filter_map(|file| Some(file.ok()?.path()))
            .collect();
        let videos: HashSet<&OsStr> = files
            .iter()
            .filter(|path| path.extension().is_some_and(|extension| extension == "mp4"))
            .filter_map(|path| path.file_stem())
            .collect();

        let mut clips: Vec<ClipEntry> = files
            .iter()
            .filter(|path| {
                path.extension()
                    .is_some_and(|extension| extension == "json")
            })
            .filter_map(|path| path.file_stem())
            .filter(|id| videos.contains(id))
            .filter_map(|id| self.entry(id.to_str()?).ok())
            .collect();

        clips.sort_by_key(|entry| std::cmp::Reverse(entry.clip.created_at));

        Ok(clips)
    }

    pub fn delete(&self, id: &str) -> Result<()> {
        self.entry(id)?;

        for extension in ["mp4", "jpg", "json"] {
            let _ = fs::remove_file(self.file(id, extension));
        }

        Ok(())
    }
}
