use serde::{Deserialize, Serialize};

use crate::stats_api::message::{GoalTag, PlayerRef};

const MANUAL_LEAD: f64 = 30.0;
const MANUAL_TAIL: f64 = 1.0;
const REPLAY_FOLLOWS_GOAL_WITHIN: f64 = 8.0;
const REPLAY_TAIL: f64 = 0.5;
const MERGE_GAP: f64 = 1.0;
const TAG_WINDOW: f64 = 3.0;
const SCORE_SETTLED_BEFORE: f64 = 0.5;
const SHORTEST_CLIP: f64 = 2.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MomentKind {
    EpicSave,
    Goal,
    /// The player asked to keep what just happened.
    Manual,
    Save,
}

#[derive(Clone, Debug)]
pub struct Moment {
    pub assister: Option<PlayerRef>,
    pub at: f64,
    pub kind: MomentKind,
    pub player: PlayerRef,
    pub speed_kph: Option<f64>,
}

#[derive(Clone, Debug)]
pub struct Snapshot {
    pub at: f64,
    pub clock_seconds: u32,
    pub overtime: bool,
    pub score: [u32; 2],
}

#[derive(Clone, Debug)]
pub struct Replay {
    pub end: Option<f64>,
    pub start: f64,
}

#[derive(Clone, Debug)]
pub struct TaggedGoal {
    pub at: f64,
    pub player: PlayerRef,
    pub tag: GoalTag,
}

/// Everything that happened during one recording, timed in seconds from its first frame.
#[derive(Clone, Debug, Default)]
pub struct MatchLog {
    pub duration: f64,
    pub kickoffs: Vec<f64>,
    pub moments: Vec<Moment>,
    pub replays: Vec<Replay>,
    pub snapshots: Vec<Snapshot>,
    pub tags: Vec<TaggedGoal>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Scope {
    Everyone,
    #[default]
    Mine,
    Team,
}

pub struct PlanOptions {
    /// Seconds kept after a goal or a save.
    pub after: f64,
    /// Seconds kept before a goal or a save.
    pub before: f64,
    pub include_replay: bool,
    /// Unknown when the game never showed whose car the camera follows; every play is kept then.
    pub local_player: Option<PlayerRef>,
    pub scope: Scope,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipMoment {
    pub assister: Option<String>,
    /// Seconds from the start of the clip.
    pub at: f64,
    pub kind: MomentKind,
    pub player: String,
    pub speed_kph: Option<f64>,
    pub tags: Vec<GoalTag>,
    pub team: u8,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ClipPlan {
    pub clock_seconds: u32,
    pub end: f64,
    pub interest: u8,
    pub moments: Vec<ClipMoment>,
    pub overtime: bool,
    /// The score once the clip is over.
    pub score: [u32; 2],
    pub start: f64,
}

struct Window {
    end: f64,
    moments: Vec<Moment>,
    start: f64,
}

fn in_scope(moment: &Moment, options: &PlanOptions) -> bool {
    if moment.kind == MomentKind::Manual {
        return true;
    }

    let Some(local) = &options.local_player else {
        return true;
    };

    match options.scope {
        Scope::Everyone => true,
        Scope::Team => moment.player.team == local.team,
        Scope::Mine => {
            moment.player.name == local.name
                || moment
                    .assister
                    .as_ref()
                    .is_some_and(|assister| assister.name == local.name)
        }
    }
}

fn window_of(moment: &Moment, log: &MatchLog, options: &PlanOptions) -> Window {
    let (start, end) = match moment.kind {
        MomentKind::Manual => (moment.at - MANUAL_LEAD, moment.at + MANUAL_TAIL),
        MomentKind::Save | MomentKind::EpicSave => {
            (moment.at - options.before, moment.at + options.after)
        }
        MomentKind::Goal => {
            let replay = log.replays.iter().find(|replay| {
                replay.start >= moment.at && replay.start <= moment.at + REPLAY_FOLLOWS_GOAL_WITHIN
            });

            let end = match replay {
                Some(Replay { end: Some(end), .. }) if options.include_replay => end + REPLAY_TAIL,
                Some(replay) if !options.include_replay => {
                    replay.start.min(moment.at + options.after)
                }
                _ => moment.at + options.after,
            };

            (moment.at - options.before, end)
        }
    };

    let kickoff = log
        .kickoffs
        .iter()
        .copied()
        .filter(|kickoff| moment.kind != MomentKind::Manual && *kickoff <= moment.at)
        .fold(0.0, f64::max);

    Window {
        end: end.min(log.duration),
        moments: vec![moment.clone()],
        start: start.max(kickoff),
    }
}

fn rank(kind: MomentKind) -> u32 {
    match kind {
        MomentKind::Goal => 50,
        MomentKind::EpicSave => 45,
        MomentKind::Save => 30,
        MomentKind::Manual => 20,
    }
}

fn tags_of(moment: &Moment, log: &MatchLog) -> Vec<GoalTag> {
    if moment.kind != MomentKind::Goal {
        return Vec::new();
    }

    let mut tags: Vec<GoalTag> = log
        .tags
        .iter()
        .filter(|tagged| {
            tagged.player.name == moment.player.name && (tagged.at - moment.at).abs() <= TAG_WINDOW
        })
        .map(|tagged| tagged.tag)
        .collect();

    tags.dedup();
    tags
}

fn interest(headline: &ClipMoment, moments: usize, snapshot: Option<&Snapshot>) -> u8 {
    let speed = headline
        .speed_kph
        .map_or(0.0, |speed| ((speed - 100.0) / 5.0).clamp(0.0, 20.0)) as u32;
    let overtime = snapshot.is_some_and(|snapshot| snapshot.overtime);
    let last_seconds =
        snapshot.is_some_and(|snapshot| !snapshot.overtime && snapshot.clock_seconds <= 10);

    let total = rank(headline.kind)
        + speed
        + if overtime { 20 } else { 0 }
        + if last_seconds { 10 } else { 0 }
        + (headline.tags.len() as u32 * 8).min(16)
        + if moments > 1 { 10 } else { 0 }
        + if headline.assister.is_some() { 5 } else { 0 };

    total.min(100) as u8
}

fn clip_of(window: Window, log: &MatchLog) -> Option<ClipPlan> {
    let moments: Vec<ClipMoment> = window
        .moments
        .iter()
        .map(|moment| ClipMoment {
            assister: moment
                .assister
                .as_ref()
                .map(|assister| assister.name.clone()),
            at: moment.at - window.start,
            kind: moment.kind,
            player: moment.player.name.clone(),
            speed_kph: moment.speed_kph,
            tags: tags_of(moment, log),
            team: moment.player.team,
        })
        .collect();

    let headline = moments.iter().max_by_key(|moment| rank(moment.kind))?;
    let headline_at = window.start + headline.at;
    let snapshot = log
        .snapshots
        .iter()
        .rfind(|snapshot| snapshot.at <= headline_at - SCORE_SETTLED_BEFORE);
    let mut score = snapshot.map_or([0, 0], |snapshot| snapshot.score);

    for goal in moments
        .iter()
        .filter(|moment| moment.kind == MomentKind::Goal)
    {
        if let Some(team_score) = score.get_mut(usize::from(goal.team)) {
            *team_score += 1;
        }
    }

    Some(ClipPlan {
        clock_seconds: snapshot.map_or(0, |snapshot| snapshot.clock_seconds),
        end: window.end,
        interest: interest(headline, moments.len(), snapshot),
        overtime: snapshot.is_some_and(|snapshot| snapshot.overtime),
        score,
        start: window.start,
        moments,
    })
}

/// Chooses what to cut out of a recording: one clip per play, with chained plays kept together.
pub fn plan(log: &MatchLog, options: &PlanOptions) -> Vec<ClipPlan> {
    let mut windows: Vec<Window> = log
        .moments
        .iter()
        .filter(|moment| in_scope(moment, options))
        .map(|moment| window_of(moment, log, options))
        .collect();

    windows.sort_by(|left, right| left.start.total_cmp(&right.start));

    let mut merged: Vec<Window> = Vec::new();

    for window in windows {
        match merged.last_mut() {
            Some(previous) if window.start <= previous.end + MERGE_GAP => {
                previous.end = previous.end.max(window.end);
                previous.moments.extend(window.moments);
            }
            _ => merged.push(window),
        }
    }

    merged
        .into_iter()
        .filter(|window| window.end - window.start >= SHORTEST_CLIP)
        .filter_map(|window| clip_of(window, log))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn player(name: &str, team: u8) -> PlayerRef {
        PlayerRef {
            name: name.to_owned(),
            team,
        }
    }

    fn goal(at: f64, scorer: &str, team: u8) -> Moment {
        Moment {
            assister: None,
            at,
            kind: MomentKind::Goal,
            player: player(scorer, team),
            speed_kph: Some(90.0),
        }
    }

    fn save(at: f64, keeper: &str, team: u8) -> Moment {
        Moment {
            assister: None,
            at,
            kind: MomentKind::Save,
            player: player(keeper, team),
            speed_kph: None,
        }
    }

    fn everyone() -> PlanOptions {
        PlanOptions {
            after: 4.0,
            before: 10.0,
            include_replay: false,
            local_player: None,
            scope: Scope::Everyone,
        }
    }

    fn mine(name: &str, team: u8) -> PlanOptions {
        PlanOptions {
            after: 4.0,
            before: 10.0,
            include_replay: false,
            local_player: Some(player(name, team)),
            scope: Scope::Mine,
        }
    }

    fn log(moments: Vec<Moment>) -> MatchLog {
        MatchLog {
            duration: 300.0,
            moments,
            ..MatchLog::default()
        }
    }

    #[test]
    fn a_clip_never_starts_before_the_kickoff_of_its_play() {
        let mut log = log(vec![goal(60.0, "Ana", 0)]);
        log.kickoffs = vec![20.0, 54.0, 90.0];

        let clips = plan(&log, &everyone());

        assert_eq!(clips[0].start, 54.0);
        assert_eq!(clips[0].moments[0].at, 6.0);
    }

    #[test]
    fn a_requested_clip_keeps_the_last_half_minute_whoever_played() {
        let mut log = log(vec![Moment {
            assister: None,
            at: 100.0,
            kind: MomentKind::Manual,
            player: player("Ana", 0),
            speed_kph: None,
        }]);
        log.kickoffs = vec![90.0];

        let clips = plan(&log, &mine("Bo", 1));

        assert_eq!((clips[0].start, clips[0].end), (70.0, 101.0));
    }

    #[test]
    fn a_goal_clip_shows_the_build_up_and_stops_when_the_replay_starts() {
        let mut log = log(vec![goal(60.0, "Ana", 0)]);
        log.replays.push(Replay {
            end: Some(72.0),
            start: 62.5,
        });

        let clips = plan(&log, &everyone());

        assert_eq!(clips.len(), 1);
        assert_eq!((clips[0].start, clips[0].end), (50.0, 62.5));
        assert_eq!(clips[0].moments[0].at, 10.0);
    }

    #[test]
    fn the_replay_is_kept_on_request() {
        let mut log = log(vec![goal(60.0, "Ana", 0)]);
        log.replays.push(Replay {
            end: Some(72.0),
            start: 62.5,
        });

        let clips = plan(
            &log,
            &PlanOptions {
                include_replay: true,
                ..everyone()
            },
        );

        assert_eq!(clips[0].end, 72.5);
    }

    #[test]
    fn a_save_followed_by_a_counter_goal_is_one_clip() {
        let clips = plan(
            &log(vec![save(50.0, "Ana", 0), goal(58.0, "Ana", 0)]),
            &everyone(),
        );

        assert_eq!(clips.len(), 1);
        assert_eq!((clips[0].start, clips[0].end), (40.0, 62.0));
        assert_eq!(
            clips[0]
                .moments
                .iter()
                .map(|moment| moment.kind)
                .collect::<Vec<_>>(),
            [MomentKind::Save, MomentKind::Goal]
        );
    }

    #[test]
    fn plays_far_apart_stay_separate() {
        let clips = plan(
            &log(vec![save(50.0, "Ana", 0), goal(120.0, "Ana", 0)]),
            &everyone(),
        );

        assert_eq!(clips.len(), 2);
    }

    #[test]
    fn my_scope_keeps_my_goals_saves_and_assists_only() {
        let assisted = Moment {
            assister: Some(player("Ana", 0)),
            ..goal(200.0, "Bo", 0)
        };
        let moments = vec![
            goal(30.0, "Bo", 0),
            save(90.0, "Ana", 0),
            save(140.0, "Cy", 1),
            assisted,
        ];

        let clips = plan(&log(moments), &mine("Ana", 0));

        assert_eq!(
            clips
                .iter()
                .map(|clip| clip.moments[0].at + clip.start)
                .collect::<Vec<_>>(),
            [90.0, 200.0]
        );
    }

    #[test]
    fn team_scope_keeps_team_mates() {
        let moments = vec![goal(30.0, "Bo", 0), save(140.0, "Cy", 1)];

        let clips = plan(
            &log(moments),
            &PlanOptions {
                scope: Scope::Team,
                ..mine("Ana", 0)
            },
        );

        assert_eq!(clips.len(), 1);
        assert_eq!(clips[0].moments[0].player, "Bo");
    }

    #[test]
    fn an_unknown_local_player_keeps_every_play() {
        let moments = vec![goal(30.0, "Bo", 0), save(140.0, "Cy", 1)];

        let clips = plan(
            &log(moments),
            &PlanOptions {
                local_player: None,
                ..mine("Ana", 0)
            },
        );

        assert_eq!(clips.len(), 2);
    }

    #[test]
    fn the_score_counts_the_goal_of_the_clip() {
        let mut log = log(vec![goal(60.0, "Cy", 1)]);
        log.snapshots.push(Snapshot {
            at: 1.0,
            clock_seconds: 290,
            overtime: false,
            score: [1, 0],
        });
        log.snapshots.push(Snapshot {
            at: 55.0,
            clock_seconds: 240,
            overtime: false,
            score: [2, 0],
        });

        let clips = plan(&log, &everyone());

        assert_eq!(clips[0].score, [2, 1]);
        assert_eq!(clips[0].clock_seconds, 240);
    }

    #[test]
    fn clips_stay_inside_the_recording() {
        let mut log = log(vec![goal(3.0, "Ana", 0), goal(299.0, "Ana", 0)]);
        log.duration = 300.0;

        let clips = plan(&log, &everyone());

        assert_eq!((clips[0].start, clips[1].end), (0.0, 300.0));
    }

    #[test]
    fn decorations_attach_to_the_goal_of_the_same_player() {
        let mut log = log(vec![goal(60.0, "Ana", 0)]);
        log.tags.push(TaggedGoal {
            at: 60.1,
            player: player("Ana", 0),
            tag: GoalTag::Aerial,
        });
        log.tags.push(TaggedGoal {
            at: 60.1,
            player: player("Bo", 0),
            tag: GoalTag::Long,
        });

        let clips = plan(&log, &everyone());

        assert_eq!(clips[0].moments[0].tags, [GoalTag::Aerial]);
    }

    #[test]
    fn an_overtime_rocket_outranks_a_plain_save() {
        let mut log = log(vec![
            save(50.0, "Ana", 0),
            Moment {
                speed_kph: Some(150.0),
                ..goal(200.0, "Ana", 0)
            },
        ]);
        log.snapshots.push(Snapshot {
            at: 190.0,
            clock_seconds: 12,
            overtime: true,
            score: [1, 1],
        });

        let clips = plan(&log, &everyone());

        assert_eq!((clips[0].interest, clips[1].interest), (30, 80));
    }
}
