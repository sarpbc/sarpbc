use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context as _, Result};
use serde::{Deserialize, Serialize};

use crate::plan::Scope;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub include_replay: bool,
    pub library_dir: PathBuf,
    /// The in-game name to clip for; empty means the car the game camera follows.
    pub player_name: String,
    pub scope: Scope,
    pub watermark: bool,
}

impl Settings {
    pub fn load(file: &Path, default_library: PathBuf) -> Self {
        fs::read_to_string(file)
            .ok()
            .and_then(|contents| serde_json::from_str(&contents).ok())
            .unwrap_or(Self {
                include_replay: false,
                library_dir: default_library,
                player_name: String::new(),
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
