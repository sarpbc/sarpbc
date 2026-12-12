use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

#[derive(Deserialize)]
pub struct Envelope {
    #[serde(rename = "Event")]
    pub event: String,
    #[serde(rename = "Data", default)]
    pub data: Value,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
pub struct PlayerRef {
    #[serde(rename = "Name", default)]
    pub name: String,
    #[serde(rename = "TeamNum", default)]
    pub team: u8,
}

#[derive(Debug, Default, Deserialize)]
struct Team {
    #[serde(rename = "Name", default)]
    name: String,
    #[serde(rename = "Score", default)]
    score: u32,
}

#[derive(Debug, Default, Deserialize)]
struct Game {
    #[serde(rename = "Teams", default)]
    teams: Vec<Team>,
    #[serde(rename = "TimeSeconds", default)]
    time_seconds: u32,
    #[serde(rename = "bOvertime", default)]
    overtime: bool,
    #[serde(rename = "bReplay", default)]
    replay: bool,
    #[serde(rename = "bHasTarget", default)]
    has_target: bool,
    #[serde(rename = "Target", default)]
    target: PlayerRef,
    #[serde(rename = "Arena", default)]
    arena: String,
    #[serde(rename = "PlaylistId", default)]
    playlist_id: Option<u32>,
}

#[derive(Debug, Default, Deserialize)]
struct UpdateState {
    #[serde(rename = "MatchGuid", default)]
    match_guid: String,
    #[serde(rename = "Players", default)]
    players: Vec<PlayerRef>,
    #[serde(rename = "Game", default)]
    game: Game,
}

#[derive(Debug, Default, Deserialize)]
struct GoalScored {
    #[serde(rename = "GoalSpeed", default)]
    goal_speed: f64,
    #[serde(rename = "Scorer", default)]
    scorer: PlayerRef,
    #[serde(rename = "Assister", default)]
    assister: Option<PlayerRef>,
}

#[derive(Debug, Default, Deserialize)]
struct StatfeedEvent {
    #[serde(rename = "EventName", default)]
    event_name: String,
    #[serde(rename = "MainTarget", default)]
    main_target: PlayerRef,
}

#[derive(Clone, Debug, PartialEq)]
pub struct GameState {
    pub arena: String,
    pub clock_seconds: u32,
    pub match_guid: String,
    pub overtime: bool,
    pub players: Vec<PlayerRef>,
    /// The game's number for the queue the match came from: 10 is ranked 1v1, 6 a private match.
    pub playlist: Option<u32>,
    pub replay: bool,
    pub score: [u32; 2],
    /// The car the camera follows, which is the local player outside replays and spectating.
    pub target: Option<PlayerRef>,
    pub team_names: [String; 2],
}

/// The kind of queue a match came from.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Queue {
    Casual,
    /// Extra modes and playlists the application does not know.
    Other,
    Private,
    Ranked,
    Tournament,
}

impl Queue {
    pub const ALL: [Self; 5] = [
        Self::Ranked,
        Self::Casual,
        Self::Private,
        Self::Tournament,
        Self::Other,
    ];

    pub fn of(playlist: Option<u32>) -> Self {
        match playlist {
            Some(1..=4) => Self::Casual,
            Some(6) => Self::Private,
            Some(10 | 11 | 13) => Self::Ranked,
            Some(34) => Self::Tournament,
            _ => Self::Other,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GoalTag {
    Aerial,
    Backwards,
    Bicycle,
    FlipReset,
    HatTrick,
    Long,
    PoolShot,
    Turtle,
}

#[derive(Clone, Debug, PartialEq)]
pub enum GameEvent {
    Goal {
        assister: Option<PlayerRef>,
        scorer: PlayerRef,
        speed_kph: f64,
    },
    GoalReplayEnd,
    GoalReplayStart,
    GoalTag {
        player: PlayerRef,
        tag: GoalTag,
    },
    Kickoff,
    MatchDestroyed,
    MatchEnded,
    MatchStarted,
    ReplayCreated,
    Save {
        epic: bool,
        player: PlayerRef,
    },
    State(GameState),
}

fn goal_tag(event_name: &str) -> Option<GoalTag> {
    match event_name {
        "AerialGoal" => Some(GoalTag::Aerial),
        "BackwardsGoal" => Some(GoalTag::Backwards),
        "BicycleGoal" => Some(GoalTag::Bicycle),
        "FlipReset" => Some(GoalTag::FlipReset),
        "HatTrick" => Some(GoalTag::HatTrick),
        "LongGoal" => Some(GoalTag::Long),
        "PoolShot" => Some(GoalTag::PoolShot),
        "TurtleGoal" => Some(GoalTag::Turtle),
        _ => None,
    }
}

fn team_field<T: Default>(teams: &mut Vec<Team>, field: impl Fn(Team) -> T) -> [T; 2] {
    let mut teams = teams.drain(..).map(field);

    [
        teams.next().unwrap_or_default(),
        teams.next().unwrap_or_default(),
    ]
}

fn decode<T: DeserializeOwned>(data: &Value) -> Option<T> {
    match data {
        // WARNING: on the TCP socket `Data` is a JSON document inside a string, while the docs show an object.
        Value::String(text) => serde_json::from_str(text).ok(),
        data => T::deserialize(data).ok(),
    }
}

/// Turns one Stats API message into the event the recorder acts on, if it is one of those.
pub fn parse(envelope: Envelope) -> Option<GameEvent> {
    match envelope.event.as_str() {
        "UpdateState" => {
            let state: UpdateState = decode(&envelope.data)?;
            let mut names = state.game.teams;
            let score = [
                names.first().map_or(0, |team| team.score),
                names.get(1).map_or(0, |team| team.score),
            ];

            Some(GameEvent::State(GameState {
                arena: state.game.arena,
                clock_seconds: state.game.time_seconds,
                match_guid: state.match_guid,
                overtime: state.game.overtime,
                players: state.players,
                playlist: state.game.playlist_id,
                replay: state.game.replay,
                score,
                target: (state.game.has_target && !state.game.target.name.is_empty())
                    .then_some(state.game.target),
                team_names: team_field(&mut names, |team| team.name),
            }))
        }
        "GoalScored" => {
            let goal: GoalScored = decode(&envelope.data)?;

            (!goal.scorer.name.is_empty()).then(|| GameEvent::Goal {
                assister: goal.assister.filter(|assister| !assister.name.is_empty()),
                scorer: goal.scorer,
                speed_kph: goal.goal_speed,
            })
        }
        "StatfeedEvent" => {
            let stat: StatfeedEvent = decode(&envelope.data)?;

            match stat.event_name.as_str() {
                "Save" => Some(GameEvent::Save {
                    epic: false,
                    player: stat.main_target,
                }),
                "EpicSave" => Some(GameEvent::Save {
                    epic: true,
                    player: stat.main_target,
                }),
                name => goal_tag(name).map(|tag| GameEvent::GoalTag {
                    player: stat.main_target,
                    tag,
                }),
            }
        }
        "GoalReplayStart" => Some(GameEvent::GoalReplayStart),
        "GoalReplayEnd" => Some(GameEvent::GoalReplayEnd),
        "MatchCreated" | "MatchInitialized" => Some(GameEvent::MatchStarted),
        "MatchEnded" => Some(GameEvent::MatchEnded),
        "RoundStarted" => Some(GameEvent::Kickoff),
        "MatchDestroyed" => Some(GameEvent::MatchDestroyed),
        "ReplayCreated" => Some(GameEvent::ReplayCreated),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(json: &str) -> Option<GameEvent> {
        parse(serde_json::from_str(json).expect("a valid envelope"))
    }

    fn player(name: &str, team: u8) -> PlayerRef {
        PlayerRef {
            name: name.to_owned(),
            team,
        }
    }

    #[test]
    fn a_goal_carries_its_scorer_assister_and_speed_in_kph() {
        let goal = event(
            r#"{"Event":"GoalScored","Data":{"GoalSpeed":90.0,"Scorer":{"Name":"Ana","Shortcut":1,"TeamNum":0},"Assister":{"Name":"Bo","Shortcut":2,"TeamNum":0}}}"#,
        );

        assert_eq!(
            goal,
            Some(GameEvent::Goal {
                assister: Some(player("Bo", 0)),
                scorer: player("Ana", 0),
                speed_kph: 90.0
            })
        );
    }

    #[test]
    fn data_sent_as_a_json_string_is_parsed_again() {
        let save = event(
            r#"{"Event":"StatfeedEvent","Data":"{\"EventName\":\"EpicSave\",\"Type\":\"Epic Save\",\"MainTarget\":{\"Name\":\"Cy\",\"Shortcut\":3,\"TeamNum\":1}}"}"#,
        );

        assert_eq!(
            save,
            Some(GameEvent::Save {
                epic: true,
                player: player("Cy", 1)
            })
        );
    }

    #[test]
    fn a_goal_without_a_scorer_is_dropped() {
        assert_eq!(
            event(
                r#"{"Event":"GoalScored","Data":{"GoalSpeed":10.0,"Scorer":{"Name":"","TeamNum":0}}}"#
            ),
            None
        );
    }

    #[test]
    fn the_state_keeps_score_clock_and_camera_target() {
        let state = event(
            r#"{"Event":"UpdateState","Data":{"MatchGuid":"abc","Players":[{"Name":"Ana","TeamNum":0},{"Name":"Cy","TeamNum":1}],"Game":{"Teams":[{"Name":"Blue","TeamNum":0,"Score":2},{"Name":"Orange","TeamNum":1,"Score":1}],"TimeSeconds":41,"bOvertime":false,"bReplay":false,"bHasTarget":true,"Target":{"Name":"Ana","TeamNum":0},"Arena":"Stadium_P","PlaylistId":10}}}"#,
        );

        assert_eq!(
            state,
            Some(GameEvent::State(GameState {
                arena: "Stadium_P".to_owned(),
                clock_seconds: 41,
                match_guid: "abc".to_owned(),
                overtime: false,
                players: vec![player("Ana", 0), player("Cy", 1)],
                playlist: Some(10),
                replay: false,
                score: [2, 1],
                target: Some(player("Ana", 0)),
                team_names: ["Blue".to_owned(), "Orange".to_owned()],
            }))
        );
    }

    #[test]
    fn stat_feed_goal_decorations_become_tags() {
        let tag = event(
            r#"{"Event":"StatfeedEvent","Data":{"EventName":"AerialGoal","MainTarget":{"Name":"Ana","TeamNum":0}}}"#,
        );

        assert_eq!(
            tag,
            Some(GameEvent::GoalTag {
                player: player("Ana", 0),
                tag: GoalTag::Aerial
            })
        );
        assert_eq!(
            event(
                r#"{"Event":"StatfeedEvent","Data":{"EventName":"Shot","MainTarget":{"Name":"Ana","TeamNum":0}}}"#
            ),
            None
        );
    }
}
