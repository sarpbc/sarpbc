use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context as _, Result};
use serde::{Deserialize, Serialize};

use crate::plan::Scope;
use crate::stats_api::message::Queue;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// The global key that keeps the last seconds of a match, as `Ctrl+Shift+F9`.
    pub clip_shortcut: String,
    pub include_replay: bool,
    pub library_dir: PathBuf,
    /// The in-game name to clip for; empty means the car the game camera follows.
    pub player_name: String,
    /// Matches from other queues are not recorded.
    pub recorded_queues: Vec<Queue>,
    pub scope: Scope,
    pub watermark: bool,
}

impl Settings {
    pub fn load(file: &Path, default_library: PathBuf) -> Self {
        fs::read_to_string(file)
            .ok()
            .and_then(|contents| serde_json::from_str(&contents).ok())
            .unwrap_or(Self {
                clip_shortcut: "F9".to_owned(),
                include_replay: false,
                library_dir: default_library,
                player_name: String::new(),
                recorded_queues: Queue::ALL.to_vec(),
                scope: Scope::default(),
                watermark: true,
            })
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        if let Some(directory) = file.parent() {
            fs::create_dir_all(directory).context("creating the settings folder")?;
        }

        fs::write(file, serde_json::to_string_pretty(self)?).context("writing the settings")
    }
}
