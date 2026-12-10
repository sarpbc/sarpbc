//! Per-player statistics computed from a `.replay` file's network frames.

mod boost;
mod geometry;
mod heatmap;
mod identity;
mod positioning;
mod possession;
mod touches;
mod tracker;

use boxcars::{HeaderProp, ParserBuilder};
use serde::Serialize;

pub use identity::Platform;

use identity::{header_platform, header_platform_id, prop, prop_f32, prop_i32, prop_str};
use tracker::{PlayerTotals, Tracker};

/// Version of the statistic definitions; bump it whenever a number would change.
pub const PARSER_VERSION: u32 = 2;

/// The statistics of one replay.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayAnalysis {
    pub rocket_league_id: Option<String>,
    pub duration_seconds: f64,
    pub blue_goals: i32,
    pub orange_goals: i32,
    pub players: Vec<PlayerAnalysis>,
    #[serde(skip)]
    pub kickoffs: u32,
}

/// The statistics of one player in one replay.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerAnalysis {
    pub name: String,
    pub platform: Platform,
    pub platform_id: Option<String>,
    /// 0 for blue, 1 for orange, in the replay's orientation.
    pub team: u8,
    pub seconds_played: f64,
    pub score: i32,
    pub touches: u32,
    pub aerial_touches: u32,
    pub kickoff_first_touches: u32,
    pub possession_seconds: f64,
    pub average_boost: f64,
    pub seconds_zero_boost: f64,
    pub big_pads: u32,
    pub small_pads: u32,
    pub stolen_big_pads: u32,
    pub average_speed: f64,
    pub seconds_supersonic: f64,
    pub seconds_in_air: f64,
    pub seconds_defensive_third: f64,
    pub seconds_offensive_third: f64,
    pub seconds_behind_ball: f64,
    pub seconds_last_defender: f64,
    #[serde(skip)]
    pub demolitions: u32,
    pub demolitions_taken: u32,
    /// Live tenths of a second per cell of a 24 × 30 grid, row-major, seen from the player's own
    /// goal: row 0 is the opponent end, column 0 the player's left.
    pub heatmap: Vec<u32>,
}

/// Why a replay could not be analysed.
#[derive(Debug, thiserror::Error)]
pub enum AnalysisError {
    #[error("the replay could not be parsed: {0}")]
    Parse(String),
    #[error("the replay has no network data")]
    NoNetworkData,
}

/// Parses a replay file and computes its statistics.
pub fn analyze(data: &[u8]) -> Result<ReplayAnalysis, AnalysisError> {
    let replay = ParserBuilder::new(data)
        .must_parse_network_data()
        .parse()
        .map_err(|error| AnalysisError::Parse(error.to_string()))?;
    let frames = &replay
        .network_frames
        .as_ref()
        .ok_or(AnalysisError::NoNetworkData)?
        .frames;
    let mut tracker = Tracker::new(&replay.objects);
    for frame in frames {
        tracker.frame(frame);
    }
    let kickoffs = tracker.kickoffs();
    let live_seconds = tracker.live_seconds();
    let network = tracker.into_players();
    let props = &replay.properties;

    let mut players = Vec::new();
    let mut matched = vec![false; network.len()];
    for stats in prop(props, "PlayerStats")
        .and_then(HeaderProp::as_array)
        .into_iter()
        .flatten()
    {
        if prop(stats, "bBot").and_then(HeaderProp::as_bool) == Some(true) {
            continue;
        }
        let team = match prop_i32(stats, "Team") {
            Some(0) => 0,
            Some(1) => 1,
            _ => continue,
        };
        let name = prop_str(stats, "Name").unwrap_or_default().to_string();
        let platform_id = header_platform_id(stats);
        let index = find(&network, platform_id.as_deref(), &name, team);
        let totals = match index {
            Some(index) => {
                matched[index] = true;
                network[index].clone()
            }
            None => PlayerTotals::default(),
        };
        players.push(player(
            name,
            prop(stats, "Platform")
                .and_then(header_platform)
                .unwrap_or(Platform::Unknown),
            platform_id,
            team,
            prop_i32(stats, "Score"),
            &totals,
        ));
    }
    for (index, totals) in network.iter().enumerate() {
        if matched[index] || totals.bot {
            continue;
        }
        let (Some(name), Some(team)) = (&totals.name, totals.team) else {
            continue;
        };
        players.push(player(
            name.clone(),
            totals.platform,
            totals.platform_id.clone(),
            team,
            None,
            totals,
        ));
    }

    Ok(ReplayAnalysis {
        rocket_league_id: prop_str(props, "Id").map(str::to_string),
        duration_seconds: round1(
            prop_f32(props, "TotalSecondsPlayed").map_or(live_seconds, f64::from),
        ),
        blue_goals: prop_i32(props, "Team0Score").unwrap_or(0),
        orange_goals: prop_i32(props, "Team1Score").unwrap_or(0),
        players,
        kickoffs,
    })
}

fn find(
    players: &[PlayerTotals],
    platform_id: Option<&str>,
    name: &str,
    team: u8,
) -> Option<usize> {
    let by_id = || {
        platform_id.and_then(|id| {
            players
                .iter()
                .position(|p| p.platform_id.as_deref() == Some(id))
        })
    };
    let by_name = |team: Option<u8>| {
        players.iter().position(|p| {
            p.name.as_deref() == Some(name) && team.is_none_or(|team| p.team == Some(team))
        })
    };
    by_id()
        .or_else(|| by_name(Some(team)))
        .or_else(|| by_name(None))
}

fn player(
    name: String,
    platform: Platform,
    platform_id: Option<String>,
    team: u8,
    header_score: Option<i32>,
    totals: &PlayerTotals,
) -> PlayerAnalysis {
    let position = &totals.positioning;
    PlayerAnalysis {
        name,
        platform,
        platform_id,
        team,
        seconds_played: round1(totals.seconds_played.unwrap_or(position.live_seconds)),
        score: totals.score.or(header_score).unwrap_or(0),
        touches: totals.touches,
        aerial_touches: totals.aerial_touches,
        kickoff_first_touches: totals.kickoff_first_touches,
        possession_seconds: round1(totals.possession_seconds),
        average_boost: round1(position.average_boost()),
        seconds_zero_boost: round1(position.zero_boost),
        big_pads: totals.big_pads,
        small_pads: totals.small_pads,
        stolen_big_pads: totals.stolen_big_pads,
        average_speed: round1(position.average_speed()),
        seconds_supersonic: round1(position.supersonic),
        seconds_in_air: round1(position.off_ground),
        seconds_defensive_third: round1(position.defensive_third),
        seconds_offensive_third: round1(position.offensive_third),
        seconds_behind_ball: round1(position.behind_ball),
        seconds_last_defender: round1(position.last_defender),
        demolitions: totals.demolitions,
        demolitions_taken: totals.demolitions_taken,
        heatmap: position.heatmap.tenths(),
    }
}

fn round1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}
