use std::path::Path;

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::json_file;

/// The wording the application shows outside its window, in the language the interface last ran in.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Labels {
    /// Carries a `{count}` placeholder.
    pub clips_ready: String,
    pub recording_failed: String,
    pub saving_failed: String,
    pub tray_open: String,
    pub tray_quit: String,
}

impl Default for Labels {
    fn default() -> Self {
        Self {
            clips_ready: "Clips ready: {count}".to_owned(),
            recording_failed: "The match could not be recorded".to_owned(),
            saving_failed: "The clips could not be saved".to_owned(),
            tray_open: "Open sarpbc.org".to_owned(),
            tray_quit: "Quit".to_owned(),
        }
    }
}

impl Labels {
    pub fn load(file: &Path) -> Self {
        json_file::read(file).unwrap_or_default()
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        json_file::write(file, self)
    }
}
