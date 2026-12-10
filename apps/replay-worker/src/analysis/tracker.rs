use std::collections::{HashMap, HashSet};

use boxcars::{ActorId, Attribute, Frame, ObjectId, RemoteId, Vector3f};

use super::boost::{self, Pickup};
use super::geometry::Vec3;
use super::identity::{Platform, remote_platform};
use super::positioning::{CarFrame, Positioning, last_defenders};
use super::possession::Possession;
use super::touches::{BallSample, CarSample, Touch, TouchDetector};

/// Height above which both the ball and the touching car make an aerial touch.
const AERIAL_Z: f32 = 300.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    Ball,
    Car,
    BoostComponent,
    Other,
}

fn kind(object: &str) -> Kind {
    if object.starts_with("Archetypes.Ball.") {
        Kind::Ball
    } else if object.starts_with("Archetypes.Car.") {
        Kind::Car
    } else if object.starts_with("Archetypes.CarComponents.CarComponent_Boost") {
        Kind::BoostComponent
    } else {
        Kind::Other
    }
}

fn team_archetype(object: &str) -> Option<u8> {
    match object {
        "Archetypes.Teams.Team0" => Some(0),
        "Archetypes.Teams.Team1" => Some(1),
        _ => None,
    }
}

#[derive(Debug, Default)]
struct Pri {
    name: Option<String>,
    unique_id: Option<RemoteId>,
    team: Option<u8>,
    bot: bool,
    score: Option<i32>,
    seconds_played: Option<f32>,
    touches: u32,
    aerial_touches: u32,
    kickoff_first_touches: u32,
    big_pads: u32,
    small_pads: u32,
    stolen_big_pads: u32,
    positioning: Positioning,
}

#[derive(Debug, Default)]
struct Car {
    driver: Option<usize>,
    location: Option<Vec3>,
    velocity: Vec3,
    boost: Option<f32>,
}

/// Totals of one player identity, merged over its replication infos (reconnections).
#[derive(Debug, Clone, Default)]
pub struct PlayerTotals {
    pub name: Option<String>,
    pub platform: Platform,
    pub platform_id: Option<String>,
    pub team: Option<u8>,
    pub bot: bool,
    pub score: Option<i32>,
    pub seconds_played: Option<f64>,
    pub touches: u32,
    pub aerial_touches: u32,
    pub kickoff_first_touches: u32,
    pub possession_seconds: f64,
    pub big_pads: u32,
    pub small_pads: u32,
    pub stolen_big_pads: u32,
    pub demolitions: u32,
    pub demolitions_taken: u32,
    pub positioning: Positioning,
}

/// Identity of a demolition. The last demolish value is re-sent periodically, even onto the
/// victim's next car with the car ids cleared, but its impact velocities stay bit-identical,
/// while two distinct demolitions never share all six components.
type DemolishKey = [u32; 6];

fn demolish_key(attacker: &Vector3f, victim: &Vector3f) -> DemolishKey {
    [
        attacker.x, attacker.y, attacker.z, victim.x, victim.y, victim.z,
    ]
    .map(f32::to_bits)
}

/// Replays the network frames and accumulates live-play statistics.
pub struct Tracker<'a> {
    objects: &'a [String],
    live_actors: HashMap<ActorId, ObjectId>,
    kinds: HashMap<ActorId, Kind>,
    teams: HashMap<ActorId, u8>,
    live_pris: HashMap<ActorId, usize>,
    pris: Vec<Pri>,
    cars: HashMap<ActorId, Car>,
    components: HashMap<ActorId, ActorId>,
    component_boost: HashMap<ActorId, f32>,
    pads: HashMap<ActorId, u8>,
    ball: Option<Vec3>,
    ball_has_been_hit: Option<bool>,
    state: Option<i32>,
    active_state: Option<i32>,
    scored_on: Option<u8>,
    team_scores: HashMap<ActorId, i32>,
    hit_team: Option<u8>,
    hit_team_changed: bool,
    kickoff_pending: bool,
    live: bool,
    live_seconds: f64,
    kickoffs: u32,
    time: f32,
    detector: TouchDetector,
    possession: Possession,
    seen_demolitions: HashSet<DemolishKey>,
    demolitions: Vec<(usize, Option<usize>)>,
}

impl<'a> Tracker<'a> {
    pub fn new(objects: &'a [String]) -> Self {
        Self {
            objects,
            live_actors: HashMap::new(),
            kinds: HashMap::new(),
            teams: HashMap::new(),
            live_pris: HashMap::new(),
            pris: Vec::new(),
            cars: HashMap::new(),
            components: HashMap::new(),
            component_boost: HashMap::new(),
            pads: HashMap::new(),
            ball: None,
            ball_has_been_hit: None,
            state: None,
            active_state: None,
            scored_on: None,
            team_scores: HashMap::new(),
            hit_team: None,
            hit_team_changed: false,
            kickoff_pending: false,
            live: false,
            live_seconds: 0.0,
            kickoffs: 0,
            time: 0.0,
            detector: TouchDetector::default(),
            possession: Possession::default(),
            seen_demolitions: HashSet::new(),
            demolitions: Vec::new(),
        }
    }

    pub fn kickoffs(&self) -> u32 {
        self.kickoffs
    }

    pub fn live_seconds(&self) -> f64 {
        self.live_seconds
    }

    fn object(&self, id: ObjectId) -> &'a str {
        self.objects
            .get(usize::from(id))
            .map(String::as_str)
            .unwrap_or_default()
    }

    pub fn frame(&mut self, frame: &Frame) {
        if self.live && frame.delta > 0.0 {
            self.sample(f64::from(frame.delta));
        }
        self.time = frame.time;
        for actor in &frame.deleted_actors {
            self.live_actors.remove(actor);
            self.remove_actor(*actor);
        }
        for actor in &frame.new_actors {
            // WARNING: replays re-announce every live actor periodically; only a new object is a new actor.
            if self.live_actors.insert(actor.actor_id, actor.object_id) == Some(actor.object_id) {
                continue;
            }
            self.remove_actor(actor.actor_id);
            let object = self.object(actor.object_id);
            if let Some(team) = team_archetype(object) {
                self.teams.insert(actor.actor_id, team);
            }
            let kind = kind(object);
            if kind == Kind::Car {
                self.cars.insert(actor.actor_id, Car::default());
            }
            self.kinds.insert(actor.actor_id, kind);
        }
        self.hit_team_changed = false;
        for update in &frame.updated_actors {
            let property = self.object(update.object_id);
            self.apply(update.actor_id, property, &update.attribute);
        }
        if self.kickoff_pending {
            self.kickoff_pending = false;
            let team = self.hit_team_changed.then_some(self.hit_team).flatten();
            if let Some(touch) = self.confirmed_touch(team) {
                self.pris[touch.player].kickoff_first_touches += 1;
            }
        } else if self.hit_team_changed && self.live {
            self.confirmed_touch(self.hit_team);
        }
    }

    fn remove_actor(&mut self, actor: ActorId) {
        self.teams.remove(&actor);
        self.live_pris.remove(&actor);
        self.cars.remove(&actor);
        self.components.remove(&actor);
        self.component_boost.remove(&actor);
        if self.kinds.remove(&actor) == Some(Kind::Ball) {
            self.ball = None;
            self.detector.reset_ball();
        }
    }

    fn pri(&mut self, actor: ActorId) -> usize {
        if let Some(index) = self.live_pris.get(&actor) {
            return *index;
        }
        self.pris.push(Pri::default());
        let index = self.pris.len() - 1;
        self.live_pris.insert(actor, index);
        index
    }

    fn car_samples(&self) -> Vec<CarSample> {
        self.cars
            .values()
            .filter_map(|car| {
                let player = car.driver?;
                Some(CarSample {
                    player,
                    team: self.pris[player].team?,
                    location: car.location?,
                })
            })
            .collect()
    }

    fn sample(&mut self, dt: f64) {
        self.live_seconds += dt;
        self.possession.tick(dt);
        let mut players = Vec::new();
        let mut frames = Vec::new();
        for car in self.cars.values() {
            let (Some(player), Some(location)) = (car.driver, car.location) else {
                continue;
            };
            let Some(team) = self.pris[player].team else {
                continue;
            };
            players.push(player);
            frames.push(CarFrame {
                team,
                location,
                velocity: car.velocity,
                boost: car.boost,
            });
        }
        let deepest = last_defenders(&frames);
        for ((player, car), last) in players.into_iter().zip(&frames).zip(deepest) {
            self.pris[player].positioning.add(car, self.ball, last, dt);
        }
    }

    fn record(&mut self, touch: Touch) {
        let pri = &mut self.pris[touch.player];
        pri.touches += 1;
        if touch.ball_z > AERIAL_Z && touch.car_z > AERIAL_Z {
            pri.aerial_touches += 1;
        }
        self.possession.touch(touch.player);
    }

    fn confirmed_touch(&mut self, team: Option<u8>) -> Option<Touch> {
        let ball = self.ball?;
        let cars = self.car_samples();
        let touch = self.detector.on_confirmed(self.time, ball, team, &cars)?;
        self.record(touch);
        Some(touch)
    }

    fn stop_play(&mut self) {
        self.live = false;
        self.possession.stop();
        self.detector.reset_ball();
    }

    fn apply(&mut self, actor: ActorId, property: &str, attribute: &Attribute) {
        match (property, attribute) {
            ("Engine.PlayerReplicationInfo:PlayerName", Attribute::String(name)) => {
                let pri = self.pri(actor);
                self.pris[pri].name = Some(name.clone());
            }
            ("Engine.PlayerReplicationInfo:UniqueId", Attribute::UniqueId(id)) => {
                let pri = self.pri(actor);
                self.pris[pri].unique_id = Some(id.remote_id.clone());
            }
            ("Engine.PlayerReplicationInfo:bBot", Attribute::Boolean(bot)) => {
                let pri = self.pri(actor);
                self.pris[pri].bot = *bot;
            }
            ("Engine.PlayerReplicationInfo:Team", Attribute::ActiveActor(team)) => {
                let team = self.teams.get(&team.actor).copied();
                let pri = self.pri(actor);
                if team.is_some() {
                    self.pris[pri].team = team;
                }
            }
            ("TAGame.PRI_TA:MatchScore", Attribute::Int(score)) => {
                let pri = self.pri(actor);
                self.pris[pri].score = Some(*score);
            }
            ("TAGame.PRI_TA:TotalGameTimePlayed", Attribute::Float(seconds)) => {
                let pri = self.pri(actor);
                self.pris[pri].seconds_played = Some(*seconds);
            }
            ("Engine.Pawn:PlayerReplicationInfo", Attribute::ActiveActor(pri)) => {
                // WARNING: the link is cleared when a car is demolished, sometimes before the demolish attribute.
                if pri.active && pri.actor.0 >= 0 {
                    let pri = self.pri(pri.actor);
                    if let Some(car) = self.cars.get_mut(&actor) {
                        car.driver = Some(pri);
                    }
                }
            }
            ("TAGame.RBActor_TA:ReplicatedRBState", Attribute::RigidBody(body)) => {
                self.rigid_body(actor, body.location.into(), body.linear_velocity);
            }
            ("TAGame.CarComponent_TA:Vehicle", Attribute::ActiveActor(car)) => {
                if self.kinds.get(&actor) == Some(&Kind::BoostComponent) && car.active {
                    self.components.insert(actor, car.actor);
                    if let (Some(boost), Some(car)) = (
                        self.component_boost.get(&actor).copied(),
                        self.cars.get_mut(&car.actor),
                    ) {
                        car.boost = Some(boost);
                    }
                }
            }
            ("TAGame.CarComponent_Boost_TA:ReplicatedBoost", Attribute::ReplicatedBoost(value)) => {
                self.boost(actor, boost::percent(value.boost_amount));
            }
            ("TAGame.CarComponent_Boost_TA:ReplicatedBoostAmount", Attribute::Byte(value)) => {
                self.boost(actor, boost::percent(*value));
            }
            ("TAGame.VehiclePickup_TA:NewReplicatedPickupData", Attribute::PickupNew(pickup)) => {
                let previous = self.pads.insert(actor, pickup.picked_up);
                if let Some(car) = pickup.instigator
                    && previous != Some(pickup.picked_up)
                {
                    self.pickup(car);
                }
            }
            ("TAGame.GameEvent_TA:ReplicatedStateName", Attribute::Int(state)) => {
                self.state = Some(*state);
                if self.live && self.active_state != Some(*state) {
                    self.stop_play();
                }
            }
            ("TAGame.GameEvent_Soccar_TA:bBallHasBeenHit", Attribute::Boolean(hit)) => {
                if self.ball_has_been_hit.replace(*hit) == Some(*hit) {
                    return;
                }
                if *hit {
                    self.kickoffs += 1;
                    self.live = true;
                    self.active_state = self.state;
                    self.kickoff_pending = true;
                    self.detector.reset_ball();
                } else {
                    self.stop_play();
                }
            }
            ("TAGame.GameEvent_Soccar_TA:ReplicatedScoredOnTeam", Attribute::Byte(team)) => {
                if self.scored_on.replace(*team) != Some(*team) && *team <= 1 {
                    self.stop_play();
                }
            }
            ("Engine.TeamInfo:Score", Attribute::Int(score)) => {
                if self
                    .team_scores
                    .insert(actor, *score)
                    .is_some_and(|previous| previous != *score)
                {
                    self.stop_play();
                }
            }
            ("TAGame.Ball_TA:HitTeamNum", Attribute::Byte(team)) => {
                if self.hit_team.replace(*team) != Some(*team) {
                    self.hit_team_changed = true;
                }
            }
            (_, Attribute::Demolish(demo)) => {
                let key = demolish_key(&demo.attack_velocity, &demo.victim_velocity);
                self.demolish(key, demo.attacker, demo.victim, None);
            }
            (_, Attribute::DemolishFx(demo)) => {
                let key = demolish_key(&demo.attack_velocity, &demo.victim_velocity);
                self.demolish(key, demo.attacker, demo.victim, None);
            }
            (_, Attribute::DemolishExtended(demo)) => {
                let key = demolish_key(&demo.attacker_velocity, &demo.victim_velocity);
                let attacker_pri = (demo.attacker_pri.active && demo.attacker_pri.actor.0 >= 0)
                    .then(|| self.pri(demo.attacker_pri.actor));
                self.demolish(key, demo.attacker.actor, demo.victim.actor, attacker_pri);
            }
            _ => {}
        }
    }

    fn rigid_body(&mut self, actor: ActorId, location: Vec3, velocity: Option<Vector3f>) {
        let velocity = velocity.map(Vec3::from).unwrap_or_default();
        match self.kinds.get(&actor) {
            Some(Kind::Ball) => {
                self.ball = Some(location);
                if self.live {
                    let cars = self.car_samples();
                    let sample = BallSample {
                        time: self.time,
                        location,
                        velocity,
                    };
                    if let Some(touch) = self.detector.on_ball(sample, &cars) {
                        self.record(touch);
                    }
                }
            }
            Some(Kind::Car) => {
                if let Some(car) = self.cars.get_mut(&actor) {
                    car.location = Some(location);
                    car.velocity = velocity;
                }
            }
            _ => {}
        }
    }

    fn boost(&mut self, component: ActorId, percent: f32) {
        self.component_boost.insert(component, percent);
        if let Some(car) = self
            .components
            .get(&component)
            .and_then(|car| self.cars.get_mut(car))
        {
            car.boost = Some(percent);
        }
    }

    fn pickup(&mut self, car: ActorId) {
        let Some((player, location)) = self
            .cars
            .get(&car)
            .and_then(|car| Some((car.driver?, car.location?)))
        else {
            return;
        };
        let Some(team) = self.pris[player].team else {
            return;
        };
        let pri = &mut self.pris[player];
        match boost::classify(location, team) {
            Pickup::Small => pri.small_pads += 1,
            Pickup::Big { stolen } => {
                pri.big_pads += 1;
                if stolen {
                    pri.stolen_big_pads += 1;
                }
            }
        }
    }

    fn demolish(
        &mut self,
        key: DemolishKey,
        attacker_car: ActorId,
        victim_car: ActorId,
        attacker_pri: Option<usize>,
    ) {
        // Hazards, goal explosions and re-sends with cleared ids have no player attacker.
        let Some(attacker) =
            attacker_pri.or_else(|| self.cars.get(&attacker_car).and_then(|car| car.driver))
        else {
            return;
        };
        if self.seen_demolitions.insert(key) {
            let victim = self.cars.get(&victim_car).and_then(|car| car.driver);
            self.demolitions.push((attacker, victim));
        }
    }

    /// Merges replication infos into one entry per player identity.
    pub fn into_players(self) -> Vec<PlayerTotals> {
        let mut players: Vec<PlayerTotals> = Vec::new();
        let mut pri_player: Vec<usize> = Vec::with_capacity(self.pris.len());
        for (pri_index, pri) in self.pris.iter().enumerate() {
            let (platform, platform_id) = pri
                .unique_id
                .as_ref()
                .map(remote_platform)
                .unwrap_or((Platform::Unknown, None));
            let existing = players
                .iter()
                .position(|p| match (&platform_id, &p.platform_id) {
                    (Some(a), Some(b)) => a == b,
                    _ => pri.name.is_some() && p.name == pri.name,
                });
            let index = existing.unwrap_or_else(|| {
                players.push(PlayerTotals {
                    platform,
                    platform_id: platform_id.clone(),
                    ..PlayerTotals::default()
                });
                players.len() - 1
            });
            let player = &mut players[index];
            if pri.name.is_some() {
                player.name.clone_from(&pri.name);
            }
            if pri.team.is_some() {
                player.team = pri.team;
            }
            player.bot |= pri.bot;
            player.score = player.score.max(pri.score);
            if let Some(seconds) = pri.seconds_played {
                *player.seconds_played.get_or_insert(0.0) += f64::from(seconds);
            }
            player.touches += pri.touches;
            player.aerial_touches += pri.aerial_touches;
            player.kickoff_first_touches += pri.kickoff_first_touches;
            player.possession_seconds += self.possession.seconds(pri_index);
            player.big_pads += pri.big_pads;
            player.small_pads += pri.small_pads;
            player.stolen_big_pads += pri.stolen_big_pads;
            merge(&mut player.positioning, &pri.positioning);
            pri_player.push(index);
        }
        for (attacker, victim) in self.demolitions {
            let attacker = pri_player[attacker];
            let victim = victim.map(|victim| pri_player[victim]);
            // Some modes credit a car's own driver for its destruction; the game does not count it.
            if victim == Some(attacker) {
                continue;
            }
            players[attacker].demolitions += 1;
            if let Some(victim) = victim {
                players[victim].demolitions_taken += 1;
            }
        }
        players
    }
}

fn merge(into: &mut Positioning, from: &Positioning) {
    into.live_seconds += from.live_seconds;
    into.speed_seconds += from.speed_seconds;
    into.supersonic += from.supersonic;
    into.off_ground += from.off_ground;
    into.defensive_third += from.defensive_third;
    into.offensive_third += from.offensive_third;
    into.behind_ball += from.behind_ball;
    into.last_defender += from.last_defender;
    into.boost_seconds += from.boost_seconds;
    into.boost_area += from.boost_area;
    into.zero_boost += from.zero_boost;
    into.heatmap.merge(&from.heatmap);
}
