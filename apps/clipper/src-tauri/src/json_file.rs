use std::fs;
use std::path::Path;

use anyhow::{Context as _, Result};
use serde::Serialize;
use serde::de::DeserializeOwned;

pub fn read<T: DeserializeOwned>(file: &Path) -> Option<T> {
    serde_json::from_str(&fs::read_to_string(file).ok()?).ok()
}

pub fn write<T: Serialize>(file: &Path, value: &T) -> Result<()> {
    if let Some(directory) = file.parent() {
        fs::create_dir_all(directory).context("creating the settings folder")?;
    }

    fs::write(file, serde_json::to_string_pretty(value)?)
        .with_context(|| format!("writing {}", file.display()))
}
