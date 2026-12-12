use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Arc, RwLock};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use anyhow::{Context as _, Result, anyhow};
use serde::Serialize;
use uuid::Uuid;

use crate::ffmpeg::Ffmpeg;
use crate::library::{Clip, Library};
use crate::plan::{
    ClipMoment, MatchLog, Moment, MomentKind, PlanOptions, Replay, Snapshot, TaggedGoal, plan,
};
use crate::recorder::{Recording, find_game_window, is_on_screen};
use crate::settings::Settings;
use crate::stats_api::client::Feed;
use crate::stats_api::message::{GameEvent, GameState, PlayerRef, Queue};

const TICK: Duration = Duration::from_millis(250);
const KEEP_RECORDING_AFTER_MATCH: Duration = Duration::from_secs(8);
const RETRY_RECORDING_AFTER: Duration = Duration::from_secs(5);
const STOP_TIMEOUT: Duration = Duration::from_secs(60);
const SAME_PLAY_WITHIN: f64 = 2.0;
const THUMBNAIL_BEFORE_MOMENT: f64 = 0.3;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum RecorderState {
    Connected,
    Recording,
    WaitingForGame,
}

pub enum SessionEvent {
    ClipsSaved(usize),
    RecordingFailed(String),
    SavingFailed(String),
    StatusChanged,
}

/// What the recorder shares with the rest of the application.
pub struct SessionContext {
    pub ffmpeg: Arc<Ffmpeg>,
    pub notify: Box<dyn Fn(SessionEvent) + Send + Sync>,
    /// Matches whose clips are still being cut.
    pub saving: AtomicUsize,
    pub settings: RwLock<Settings>,
    pub state: RwLock<RecorderState>,
}

struct ActiveMatch {
    game: GameState,
    local_player: Option<PlayerRef>,
    log: MatchLog,
    recording: Recording,
    source: PathBuf,
    stop_at: Option<Instant>,
}

fn now_in_milliseconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as u64)
}

fn stop_within(recording: Recording, timeout: Duration) -> Result<()> {
    let (done, stopped) = mpsc::channel();

    thread::spawn(move || {
        let _ = done.send(recording.stop());
    });

    stopped
        .recv_timeout(timeout)
        .map_err(|_| anyhow!("the recording did not stop in time"))?
}

fn save_clips(mut active: ActiveMatch, context: &SessionContext) -> Result<usize> {
    let duration = active.recording.position();

    stop_within(active.recording, STOP_TIMEOUT)?;

    let Some(duration) = duration else {
        return Ok(0);
    };

    let settings = context.settings.read().expect("settings lock").clone();

    active.log.duration = duration;

    let options = PlanOptions {
        after: f64::from(settings.seconds_after),
        before: f64::from(settings.seconds_before),
        include_replay: settings.include_replay,
        local_player: local_player_of(&active.game, active.local_player.as_ref(), &settings),
        scope: settings.scope,
    };

    let library = Library::open(&settings.library_dir)?;
    let clips = plan(&active.log, &options);
    let match_id = Uuid::new_v4().to_string();
    let team_size = (0..2)
        .map(|team| {
            active
                .game
                .players
                .iter()
                .filter(|player| player.team == team)
                .count()
        })
        .max()
        .unwrap_or(0);

    for clip in &clips {
        let id = Uuid::new_v4().to_string();
        let video = library.video_path(&id);
        let planned = clip.end - clip.start;

        context
            .ffmpeg
            .cut(&active.source, clip.start, planned, &video)?;

        // WARNING: a cut starts on the key frame before the planned start, so the clip runs longer and its moments sit later.
        let duration = context.ffmpeg.duration(&video)?;
        let lead = (duration - planned).max(0.0);
        let moments: Vec<ClipMoment> = clip
            .moments
            .iter()
            .map(|moment| ClipMoment {
                at: moment.at + lead,
                ..moment.clone()
            })
            .collect();
        let headline = moments
            .iter()
            .find(|moment| moment.kind == MomentKind::Goal)
            .or(moments.first());

        context.ffmpeg.thumbnail(
            &video,
            headline.map_or(0.0, |moment| (moment.at - THUMBNAIL_BEFORE_MOMENT).max(0.0)),
            &library.thumbnail_path(&id),
        )?;

        library.save(&Clip {
            arena: active.game.arena.clone(),
            clock_seconds: clip.clock_seconds,
            created_at: now_in_milliseconds(),
            duration,
            final_score: active.game.score,
            id,
            interest: clip.interest,
            local_player: options
                .local_player
                .as_ref()
                .map(|player| player.name.clone()),
            local_team: options.local_player.as_ref().map(|player| player.team),
            match_id: match_id.clone(),
            moments,
            overtime: clip.overtime,
            queue: Queue::of(active.game.playlist),
            score: clip.score,
            team_names: active.game.team_names.clone(),
            team_size,
        })?;
    }

    Ok(clips.len())
}

fn local_player_of(
    game: &GameState,
    followed: Option<&PlayerRef>,
    settings: &Settings,
) -> Option<PlayerRef> {
    let name = settings.player_name.trim();

    if name.is_empty() {
        return followed.cloned();
    }

    game.players
        .iter()
        .find(|player| player.name.eq_ignore_ascii_case(name))
        .cloned()
}

struct Session {
    active: Option<ActiveMatch>,
    connected: bool,
    context: Arc<SessionContext>,
    /// The match is over but the game still reports its podium; nothing new to record until the next one.
    match_over: bool,
    /// One report per match is enough: the recorder retries every few seconds.
    recording_failure_reported: bool,
    retry_recording_at: Instant,
    watching_replay_file: bool,
}

impl Session {
    fn publish_state(&self) {
        let state = match (&self.active, self.connected) {
            (Some(_), _) => RecorderState::Recording,
            (None, true) => RecorderState::Connected,
            (None, false) => RecorderState::WaitingForGame,
        };

        let mut current = self.context.state.write().expect("state lock");

        if *current != state {
            *current = state;
            drop(current);
            (self.context.notify)(SessionEvent::StatusChanged);
        }
    }

    fn start(&mut self, game: GameState) {
        if Instant::now() < self.retry_recording_at {
            return;
        }

        self.retry_recording_at = Instant::now() + RETRY_RECORDING_AFTER;

        let Some(window) = find_game_window().filter(is_on_screen) else {
            return;
        };

        let settings = self.context.settings.read().expect("settings lock").clone();

        let started = Library::open(&settings.library_dir)
            .and_then(|library| library.recordings_directory())
            .and_then(|directory| {
                let source = directory.join(format!("{}.mp4", Uuid::new_v4()));

                Recording::start(window, &source, settings.frame_rate, settings.quality)
                    .inspect_err(|_| {
                        let _ = fs::remove_file(&source);
                    })
                    .map(|recording| (recording, source))
            });

        match started {
            Ok((recording, source)) => {
                self.recording_failure_reported = false;
                self.active = Some(ActiveMatch {
                    game,
                    local_player: None,
                    log: MatchLog::default(),
                    recording,
                    source,
                    stop_at: None,
                });
            }
            Err(error) if self.recording_failure_reported => {
                eprintln!("could not record the match: {error:#}");
            }
            Err(error) => {
                self.recording_failure_reported = true;
                (self.context.notify)(SessionEvent::RecordingFailed(format!("{error:#}")));
            }
        }
    }

    fn finish(&mut self) {
        let Some(active) = self.active.take() else {
            return;
        };

        let context = Arc::clone(&self.context);

        context.saving.fetch_add(1, Ordering::Relaxed);
        (context.notify)(SessionEvent::StatusChanged);

        thread::spawn(move || {
            let source = active.source.clone();

            match save_clips(active, &context).context("saving the clips of the match") {
                Ok(0) => {}
                Ok(count) => (context.notify)(SessionEvent::ClipsSaved(count)),
                Err(error) => (context.notify)(SessionEvent::SavingFailed(format!("{error:#}"))),
            }

            let _ = fs::remove_file(source);

            context.saving.fetch_sub(1, Ordering::Relaxed);
            (context.notify)(SessionEvent::StatusChanged);
        });
    }

    fn records(&self, game: &GameState) -> bool {
        self.context
            .settings
            .read()
            .expect("settings lock")
            .recorded_queues
            .contains(&Queue::of(game.playlist))
    }

    fn on_state(&mut self, game: GameState) {
        let Some(active) = &mut self.active else {
            if game.players.len() >= 2
                && !self.match_over
                && !self.watching_replay_file
                && self.records(&game)
            {
                self.start(game);
            }

            return;
        };

        let Some(at) = active.recording.position() else {
            return;
        };

        if !game.replay && game.target.is_some() {
            active.local_player.clone_from(&game.target);
        }

        let changed = active.log.snapshots.last().is_none_or(|last| {
            last.score != game.score
                || last.clock_seconds != game.clock_seconds
                || last.overtime != game.overtime
        });

        if changed {
            active.log.snapshots.push(Snapshot {
                at,
                clock_seconds: game.clock_seconds,
                overtime: game.overtime,
                score: game.score,
            });
        }

        active.game = game;
    }

    fn on_clip_requested(&mut self) {
        let Some(active) = &mut self.active else {
            return;
        };

        if let Some(at) = active.recording.position() {
            active.log.moments.push(Moment {
                assister: None,
                at,
                kind: MomentKind::Manual,
                player: active.local_player.clone().unwrap_or_default(),
                speed_kph: None,
            });
        }
    }

    fn on_event(&mut self, event: GameEvent) {
        match event {
            GameEvent::State(game) => return self.on_state(game),
            GameEvent::MatchStarted => self.match_over = false,
            GameEvent::MatchDestroyed => {
                self.match_over = false;
                self.recording_failure_reported = false;
                self.watching_replay_file = false;

                return self.finish();
            }
            GameEvent::ReplayCreated => self.watching_replay_file = true,
            _ => {}
        }

        let Some(active) = &mut self.active else {
            return;
        };

        let Some(at) = active.recording.position() else {
            return;
        };

        let already_logged = |log: &MatchLog, kind: MomentKind, player: &PlayerRef| {
            log.moments.iter().any(|moment| {
                moment.kind == kind
                    && moment.player.name == player.name
                    && at - moment.at < SAME_PLAY_WITHIN
            })
        };

        match event {
            GameEvent::Goal {
                assister,
                scorer,
                speed_kph,
            } => {
                if !already_logged(&active.log, MomentKind::Goal, &scorer) {
                    active.log.moments.push(Moment {
                        assister,
                        at,
                        kind: MomentKind::Goal,
                        player: scorer,
                        speed_kph: Some(speed_kph),
                    });
                }
            }
            GameEvent::Save { epic, player } => {
                let kind = if epic {
                    MomentKind::EpicSave
                } else {
                    MomentKind::Save
                };

                if !already_logged(&active.log, kind, &player) {
                    active.log.moments.push(Moment {
                        assister: None,
                        at,
                        kind,
                        player,
                        speed_kph: None,
                    });
                }
            }
            GameEvent::GoalTag { player, tag } => {
                active.log.tags.push(TaggedGoal { at, player, tag })
            }
            GameEvent::GoalReplayStart => active.log.replays.push(Replay {
                end: None,
                start: at,
            }),
            GameEvent::GoalReplayEnd => {
                if let Some(replay) = active.log.replays.last_mut() {
                    replay.end.get_or_insert(at);
                }
            }
            GameEvent::Kickoff => active.log.kickoffs.push(at),
            GameEvent::MatchEnded => {
                self.match_over = true;
                active.stop_at = Some(Instant::now() + KEEP_RECORDING_AFTER_MATCH);
            }
            GameEvent::State(_)
            | GameEvent::MatchStarted
            | GameEvent::MatchDestroyed
            | GameEvent::ReplayCreated => {}
        }
    }
}

/// Records every match the game reports and saves its clips, until the feed closes.
pub fn run(feed: Receiver<Feed>, context: Arc<SessionContext>) {
    let mut session = Session {
        active: None,
        connected: false,
        context,
        match_over: false,
        recording_failure_reported: false,
        retry_recording_at: Instant::now(),
        watching_replay_file: false,
    };

    loop {
        match feed.recv_timeout(TICK) {
            Ok(Feed::ClipRequested) => session.on_clip_requested(),
            Ok(Feed::Connected) => session.connected = true,
            Ok(Feed::Disconnected) => {
                session.connected = false;
                session.match_over = false;
                session.recording_failure_reported = false;
                session.watching_replay_file = false;
                session.finish();
            }
            Ok(Feed::Event(event)) => session.on_event(event),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }

        let over = session.active.as_ref().is_some_and(|active| {
            active.recording.is_finished()
                || active
                    .stop_at
                    .is_some_and(|stop_at| Instant::now() >= stop_at)
        });

        if over {
            session.finish();
        }

        session.publish_state();
    }
}
