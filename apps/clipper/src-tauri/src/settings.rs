use std::path::{Path, PathBuf};

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::json_file;
use crate::plan::Scope;
use crate::recorder::Quality;
use crate::stats_api::message::Queue;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub clip_shortcut: String,
    pub frame_rate: u32,
    pub include_replay: bool,
    pub library_dir: PathBuf,
    pub player_name: String,
    pub quality: Quality,
    pub recorded_queues: Vec<Queue>,
    pub scope: Scope,
    pub seconds_after: u32,
    pub seconds_before: u32,
}

impl Settings {
    pub fn load(file: &Path, default_library: PathBuf) -> Self {
        json_file::read(file).unwrap_or(Self {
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
        json_file::write(file, self)
    }
}
