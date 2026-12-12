use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context as _, Result};
use serde::{Deserialize, Serialize};

use crate::plan::Scope;
use crate::recorder::Quality;
use crate::stats_api::message::Queue;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// The global key that keeps the last seconds of a match, as `Ctrl+Shift+F9`.
    pub clip_shortcut: String,
    /// The highest rate recorded; a lower one is used when it would judder on the screen.
    pub frame_rate: u32,
    pub include_replay: bool,
    pub library_dir: PathBuf,
    /// The in-game name to clip for; empty means the car the game camera follows.
    pub player_name: String,
    pub quality: Quality,
    /// Matches from other queues are not recorded.
    pub recorded_queues: Vec<Queue>,
    pub scope: Scope,
    /// Kept after a goal or a save.
    pub seconds_after: u32,
    /// Kept before a goal or a save, never earlier than its kickoff.
    pub seconds_before: u32,
}

impl Settings {
    pub fn load(file: &Path, default_library: PathBuf) -> Self {
        fs::read_to_string(file)
            .ok()
            .and_then(|contents| serde_json::from_str(&contents).ok())
            .unwrap_or(Self {
                clip_shortcut: "F9".to_owned(),
                frame_rate: 60,
                include_replay: false,
                library_dir: default_library,
                player_name: String::new(),
                quality: Quality::High,
                recorded_queues: Queue::ALL.to_vec(),
                scope: Scope::default(),
                seconds_after: 4,
                seconds_before: 10,
            })
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        if let Some(directory) = file.parent() {
            fs::create_dir_all(directory).context("creating the settings folder")?;
        }

        fs::write(file, serde_json::to_string_pretty(self)?).context("writing the settings")
    }
}
