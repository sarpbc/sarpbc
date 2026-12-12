use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context as _, Result};

const SECTION: &str = "[TAGame.MatchStatsExporter_TA]";
const SEND_RATE_KEY: &str = "PacketSendRate";
const PORT_KEY: &str = "Port";
const SEND_RATE: u32 = 10;

pub const DEFAULT_PORT: u16 = 49123;

/// Where Rocket League keeps the Stats API settings of the Windows user.
pub fn config_path(documents: &Path) -> PathBuf {
    documents
        .join("My Games")
        .join("Rocket League")
        .join("TAGame")
        .join("Config")
        .join("TAStatsAPI.ini")
}

fn value_of<'a>(contents: &'a str, key: &str) -> Option<&'a str> {
    contents.lines().find_map(|line| {
        let (name, value) = line.split_once('=')?;

        (name.trim() == key).then_some(value.trim())
    })
}

/// The port the game listens on, when the Stats API is switched on.
pub fn enabled_port(contents: &str) -> Option<u16> {
    let rate: f64 = value_of(contents, SEND_RATE_KEY)?.parse().ok()?;

    (rate > 0.0).then(|| {
        value_of(contents, PORT_KEY)
            .and_then(|port| port.parse().ok())
            .unwrap_or(DEFAULT_PORT)
    })
}

/// The settings file with the Stats API switched on, or `None` when it already is.
pub fn with_stats_enabled(contents: &str) -> Option<String> {
    if enabled_port(contents).is_some() {
        return None;
    }

    let rate = format!("{SEND_RATE_KEY}={SEND_RATE}");

    if value_of(contents, SEND_RATE_KEY).is_some() {
        let lines: Vec<&str> = contents
            .lines()
            .map(|line| {
                if line
                    .split('=')
                    .next()
                    .is_some_and(|name| name.trim() == SEND_RATE_KEY)
                {
                    rate.as_str()
                } else {
                    line
                }
            })
            .collect();

        return Some(lines.join("\r\n") + "\r\n");
    }

    if contents.contains(SECTION) {
        return Some(contents.replacen(SECTION, &format!("{SECTION}\r\n{rate}"), 1));
    }

    Some(format!(
        "{SECTION}\r\n{PORT_KEY}={DEFAULT_PORT}\r\n{rate}\r\n\r\n{contents}"
    ))
}

pub fn read_enabled_port(path: &Path) -> Option<u16> {
    enabled_port(&fs::read_to_string(path).ok()?)
}

/// Switches the Stats API on. Returns whether the file changed, which the game only reads at launch.
pub fn enable(path: &Path) -> Result<bool> {
    let contents = fs::read_to_string(path).unwrap_or_default();

    let Some(enabled) = with_stats_enabled(&contents) else {
        return Ok(false);
    };

    if let Some(directory) = path.parent() {
        fs::create_dir_all(directory).context("creating the Rocket League config folder")?;
    }

    fs::write(path, enabled).context("writing the Stats API settings")?;

    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    const DISABLED: &str = "[TAGame.MatchStatsExporter_TA]\r\nPort=49123\r\nWebPort=49124\r\nPacketSendRate=0\r\n\r\n[IniVersion]\r\n0=1785955160.000000\r\n";

    #[test]
    fn a_zero_send_rate_means_disabled() {
        assert_eq!(enabled_port(DISABLED), None);
    }

    #[test]
    fn enabling_keeps_every_other_line() {
        let enabled = with_stats_enabled(DISABLED).expect("the file changes");

        assert_eq!(
            enabled,
            DISABLED.replace("PacketSendRate=0", "PacketSendRate=10")
        );
        assert_eq!(enabled_port(&enabled), Some(49123));
    }

    #[test]
    fn a_rate_someone_else_chose_is_left_alone() {
        let contents = DISABLED
            .replace("PacketSendRate=0", "PacketSendRate=30.0")
            .replace("Port=49123", "Port=50000");

        assert_eq!(with_stats_enabled(&contents), None);
        assert_eq!(enabled_port(&contents), Some(50000));
    }

    #[test]
    fn a_missing_file_gets_the_whole_section() {
        let enabled = with_stats_enabled("").expect("the file changes");

        assert_eq!(enabled_port(&enabled), Some(DEFAULT_PORT));
    }

    #[test]
    fn a_section_without_the_rate_gains_it() {
        let enabled = with_stats_enabled("[TAGame.MatchStatsExporter_TA]\r\nPort=49123\r\n")
            .expect("the file changes");

        assert_eq!(enabled_port(&enabled), Some(49123));
    }
}
