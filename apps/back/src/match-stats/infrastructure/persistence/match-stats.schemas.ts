import { defineEntity, p } from "@mikro-orm/core";
import type { ReplayAnalysisStatus, StatsImportItem, StatsImportStatus } from "@sarpbc/types";
import { Player } from "../../../roster/infrastructure/roster-persistence";
import {
  Match,
  TournamentEvent,
  TournamentParticipant,
} from "../../../tournament/infrastructure/competition-persistence";
import type { BallchasingPlayerStats } from "../../application/ports";
import type { Side } from "../../domain/replay-matching";
import { MatchGame } from "./match-game.entity";
import { MatchGamePlayer } from "./match-game-player.entity";
import { MatchGameReplay } from "./match-game-replay.entity";
import { PlayerPlatformLink } from "./player-platform-link.entity";
import { MatchGameExclusion } from "./match-game-exclusion.entity";
import { MatchStatsImport } from "./match-stats-import.entity";
import { EventBallchasingGroup } from "./event-ballchasing-group.entity";
import { ReplayAnalysis } from "./replay-analysis.entity";

export const MatchGameSchema = defineEntity({
  class: MatchGame,
  indexes: [{ properties: ["match"] }],
  properties: {
    blueParticipant: p.manyToOne(TournamentParticipant),
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    match: p.manyToOne(Match).deleteRule("cascade"),
    number: p.integer(),
    orangeParticipant: p.manyToOne(TournamentParticipant),
    replays: p.oneToMany(MatchGameReplay).mappedBy("game"),
  },
  uniques: [{ properties: ["match", "number"] }],
});

export const MatchGameReplaySchema = defineEntity({
  class: MatchGameReplay,
  properties: {
    ballchasingId: p.string(),
    blueGoals: p.integer(),
    game: p.manyToOne(MatchGame).deleteRule("cascade"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    orangeGoals: p.integer(),
    playedAt: p.datetime().type("timestamptz").nullable(),
    players: p.oneToMany(MatchGamePlayer).mappedBy("replay"),
    position: p.integer(),
    rocketLeagueId: p.string().nullable(),
  },
  uniques: [{ properties: ["ballchasingId"] }, { properties: ["game", "position"] }],
});

// WARNING: numeric keeps the figure Ballchasing sent and adds up exactly; a float column would make a rating depend on the order its games are read in.
const ballchasingStat = (path: string) =>
  p
    .decimal("number")
    .columnType("numeric")
    .nullable()
    .generated(`((ballchasing_stats #>> '{${path}}')::numeric) stored`);

export const MatchGamePlayerSchema = defineEntity({
  class: MatchGamePlayer,
  indexes: [{ properties: ["replay"] }, { properties: ["player"] }],
  properties: {
    aerialTouches: p.integer().nullable(),
    assists: p.integer(),
    averageBoost: p.float().nullable(),
    averageSpeed: p.float().nullable(),
    ballchasingDemolitionsTaken: ballchasingStat("demo,taken"),
    ballchasingGoalsConcededAsLastDefender: ballchasingStat(
      "positioning,goals_against_while_last_defender",
    ),
    ballchasingSecondsBehindBall: ballchasingStat("positioning,time_behind_ball"),
    ballchasingSecondsOffensiveThird: ballchasingStat("positioning,time_offensive_third"),
    ballchasingSmallPadsStolen: ballchasingStat("boost,count_stolen_small"),
    ballchasingStats: p.json().$type<BallchasingPlayerStats>().nullable(),
    bigPads: p.integer().nullable(),
    demolitions: p.integer(),
    demolitionsTaken: p.integer().nullable(),
    goals: p.integer(),
    hasBallchasingStats: p.boolean().generated("(ballchasing_stats is not null) stored"),
    heatmap: p.json().$type<number[]>().nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    kickoffFirstTouches: p.integer().nullable(),
    name: p.text(),
    platform: p.text(),
    platformId: p.text().nullable(),
    player: p.manyToOne(Player).nullable().deleteRule("set null"),
    possessionSeconds: p.float().nullable(),
    replay: p.manyToOne(MatchGameReplay).deleteRule("cascade"),
    saves: p.integer(),
    secondsBehindBall: p.float().nullable(),
    secondsDefensiveThird: p.float().nullable(),
    secondsInAir: p.float().nullable(),
    secondsLastDefender: p.float().nullable(),
    secondsOffensiveThird: p.float().nullable(),
    secondsPlayed: p.float().nullable(),
    secondsSupersonic: p.float().nullable(),
    secondsZeroBoost: p.float().nullable(),
    shots: p.integer(),
    side: p.text().$type<Side>(),
    smallPads: p.integer().nullable(),
    touches: p.integer().nullable(),
  },
});

export const ReplayAnalysisSchema = defineEntity({
  class: ReplayAnalysis,
  indexes: [{ properties: ["status", "availableAt"] }],
  properties: {
    attempts: p.integer().default(0),
    availableAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    durationSeconds: p.float().nullable(),
    error: p.text().nullable(),
    fileSize: p.integer().nullable(),
    fileStored: p.boolean().default(false),
    finishedAt: p.datetime().type("timestamptz").nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    leaseExpiresAt: p.datetime().type("timestamptz").nullable(),
    leaseId: p.uuid().nullable(),
    parserVersion: p.integer().nullable(),
    queuedAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    replay: p.oneToOne(MatchGameReplay).owner().deleteRule("cascade"),
    status: p.text().$type<ReplayAnalysisStatus>(),
  },
});

export const PlayerPlatformLinkSchema = defineEntity({
  class: PlayerPlatformLink,
  indexes: [{ properties: ["player"] }],
  properties: {
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    platform: p.text(),
    platformId: p.text(),
    player: p.manyToOne(Player).deleteRule("cascade"),
  },
  uniques: [{ properties: ["platform", "platformId"] }],
});

export const MatchGameExclusionSchema = defineEntity({
  class: MatchGameExclusion,
  properties: {
    ballchasingId: p.text().primary(),
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
  },
});

export const MatchStatsImportSchema = defineEntity({
  class: MatchStatsImport,
  indexes: [{ properties: ["event", "createdAt"] }],
  properties: {
    createdAt: p.datetime().type("timestamptz"),
    error: p.text().nullable(),
    event: p.manyToOne(TournamentEvent).deleteRule("cascade"),
    finishedAt: p.datetime().type("timestamptz").nullable(),
    groupId: p.text(),
    id: p.uuid().primary(),
    items: p.json().$type<StatsImportItem[]>().default([]),
    processed: p.integer().default(0),
    startedAt: p.datetime().type("timestamptz").nullable(),
    status: p.text().$type<StatsImportStatus>(),
    total: p.integer().nullable(),
  },
});

export const EventBallchasingGroupSchema = defineEntity({
  class: EventBallchasingGroup,
  properties: {
    event: p.manyToOne(TournamentEvent).deleteRule("cascade"),
    groupId: p.text(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    updatedAt: p.datetime().type("timestamptz").defaultRaw("now()"),
  },
  uniques: [{ properties: ["event"] }],
});
