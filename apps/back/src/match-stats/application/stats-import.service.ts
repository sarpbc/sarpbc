import { v4 } from "uuid";
import type { StatsImportFailedReason, StatsImportItem } from "@sarpbc/types";
import { mapSequentially } from "../../common/application/sequentially";
import { ApplicationError } from "../../common/domain/errors/application-error";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { parseBallchasingRef } from "../domain/ballchasing-ref";
import { assignReplays, byPlayedAt, firstReplay } from "../domain/replay-matching";
import type {
  GameSegment,
  ReplayAssignment,
  ReplaySummary,
  RosterPlayer,
} from "../domain/replay-matching";
import { isActive } from "../domain/stats-import";
import type { StatsImport } from "../domain/stats-import";
import {
  buildGameRecord,
  hasBothTeams,
  platformAccounts,
  requireBallchasing,
  requireEvent,
} from "./game-record";
import type { ReplaySegment } from "./game-record";
import type {
  BallchasingSource,
  EventStatsGroups,
  GameStatsStore,
  StatsCandidates,
  StatsImportScheduler,
  StatsImportStore,
} from "./ports";

const RECENT_IMPORTS = 5;

type MatchedGame = Extract<ReplayAssignment, { kind: "matched" }>;

const itemBase = (replay: ReplaySummary) => ({
  playedAt: replay.playedAt?.toISOString() ?? null,
  replayId: replay.id,
  title: replay.title,
});

const scoresAgree = (segments: readonly GameSegment[], fetched: readonly ReplaySegment[]) => {
  const goals = new Map<string, number>();

  return segments.every(({ replay, sides }, index) => {
    const { stats } = fetched[index];
    goals.set(sides.blue, (goals.get(sides.blue) ?? 0) + stats.blueGoals);
    goals.set(sides.orange, (goals.get(sides.orange) ?? 0) + stats.orangeGoals);

    return (
      goals.get(sides.blue) === replay.blue.goals && goals.get(sides.orange) === replay.orange.goals
    );
  });
};

export const INTERRUPTED_IMPORT_ERROR =
  "The import stopped when the API restarted. Run it again; games already imported are skipped.";

/** Replays can reach Ballchasing hours after a match; past this, staff sync by hand. */
export const AUTO_SYNC_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/** A PandaScore re-sync republishes every decided match, so automatic runs of an event are spaced. */
export const AUTO_SYNC_SPACING_MS = 10 * 60 * 1000;

export interface EventStatsSync {
  groupId: string | null;
  imports: StatsImport[];
}

export class StatsImportService {
  constructor(
    private readonly source: BallchasingSource | null,
    private readonly candidates: StatsCandidates,
    private readonly groups: EventStatsGroups,
    private readonly games: GameStatsStore,
    private readonly imports: StatsImportStore,
    private readonly scheduler: StatsImportScheduler,
    private readonly reportFailure: (cause: unknown) => void,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async state(eventId: string) {
    await requireEvent(this.candidates, eventId);

    const [groupId, imports] = await Promise.all([
      this.groups.group(eventId),
      this.imports.latest(eventId, RECENT_IMPORTS),
    ]);

    return { groupId, imports } satisfies EventStatsSync;
  }

  /** Setting a group imports every finished match of the event right away. */
  async setGroup(eventId: string, group: string | null) {
    const groupId = group === null ? null : parseBallchasingRef("group", group);

    if (groupId !== null) {
      requireBallchasing(this.source);
    }

    await requireEvent(this.candidates, eventId);
    await this.groups.setGroup(eventId, groupId);

    if (groupId !== null) {
      await this.start(eventId, groupId);
    }

    return await this.state(eventId);
  }

  async request(eventId: string) {
    requireBallchasing(this.source);
    await requireEvent(this.candidates, eventId);
    const groupId = await this.groups.group(eventId);

    if (groupId === null) {
      throw new InvalidInputError({
        code: "ballchasing_group_missing",
        message: "Set the event's Ballchasing group first.",
      });
    }

    const statsImport = await this.start(eventId, groupId);

    if (statsImport === null) {
      throw new ConflictError({
        code: "stats_import_running",
        message: "A stats import is already running for this event. Wait for it to finish.",
      });
    }

    return statsImport;
  }

  /** Best effort, after a match is decided: imports its event when the match has no stats yet. */
  async syncMatch(matchId: string) {
    await this.startAutomatic(matchId);
  }

  /** Retries the events whose recent matches still lack stats, for replays uploaded late. */
  async syncAwaiting() {
    await this.startAutomatic();
  }

  async recent(eventId: string) {
    return await this.imports.latest(eventId, RECENT_IMPORTS);
  }

  private async startAutomatic(matchId?: string) {
    if (!this.source) {
      return;
    }

    const now = this.now();

    const due = await this.groups.awaitingStats(
      new Date(now.getTime() - AUTO_SYNC_WINDOW_MS),
      matchId,
    );

    await mapSequentially(due, async ({ eventId, groupId }) => {
      const [latest]: (StatsImport | undefined)[] = await this.imports.latest(eventId, 1);

      if (
        latest === undefined ||
        now.getTime() - latest.createdAt.getTime() >= AUTO_SYNC_SPACING_MS
      ) {
        await this.start(eventId, groupId);
      }
    });
  }

  private async start(eventId: string, groupId: string) {
    const [latest]: (StatsImport | undefined)[] = await this.imports.latest(eventId, 1);

    if (latest !== undefined && isActive(latest)) {
      return null;
    }

    const statsImport: StatsImport = {
      createdAt: this.now(),
      error: null,
      eventId,
      finishedAt: null,
      groupId,
      id: v4(),
      items: [],
      processed: 0,
      startedAt: null,
      status: "pending",
      total: null,
    };

    await this.imports.create(statsImport);
    this.scheduler.schedule(async () => {
      await this.run(statsImport.id);
    });

    return statsImport;
  }

  async failInterrupted() {
    return await this.imports.failUnfinished(INTERRUPTED_IMPORT_ERROR);
  }

  async run(importId: string) {
    const statsImport = await this.imports.load(importId);

    const { source } = this;

    if (!statsImport || statsImport.status !== "pending" || !source) {
      return;
    }

    statsImport.status = "running";
    statsImport.startedAt = this.now();
    await this.imports.save(statsImport);

    try {
      const replays = await source.groupReplays(statsImport.groupId);
      const matches = await this.candidates.eventMatches(statsImport.eventId);
      const replayIds = replays.map((replay) => replay.id);

      const [stored, excluded, incomplete] = await Promise.all([
        this.games.locations(replayIds),
        this.games.excluded(replayIds),
        this.games.withoutRatingInputs(replayIds),
      ]);

      const rosters = new Map(
        matches.flatMap((match) =>
          match.participants.map((participant) => [participant.id, participant.players] as const),
        ),
      );

      const assignments = assignReplays(replays, matches, stored, excluded).toSorted((a, b) =>
        byPlayedAt(firstReplay(a), firstReplay(b)),
      );

      statsImport.total = replays.length;
      await this.imports.save(statsImport);

      await mapSequentially(assignments, async (assignment) => {
        const items = await this.process(source, assignment, rosters, incomplete);
        statsImport.items.push(...items);
        statsImport.processed += items.length;
        await this.imports.save(statsImport);
      });

      statsImport.status = "completed";
    } catch (error) {
      statsImport.status = "failed";
      statsImport.error =
        error instanceof ApplicationError
          ? error.message
          : "The import failed unexpectedly. Check the API logs, then run it again.";

      if (!(error instanceof ApplicationError)) {
        this.reportFailure(error);
      }
    }

    statsImport.finishedAt = this.now();
    await this.imports.save(statsImport);
    await this.imports.prune(statsImport.eventId, RECENT_IMPORTS);

    const groupId = await this.groups.group(statsImport.eventId);

    if (groupId !== null && groupId !== statsImport.groupId) {
      await this.start(statsImport.eventId, groupId);
    }
  }

  private async process(
    source: BallchasingSource,
    assignment: ReplayAssignment,
    rosters: ReadonlyMap<string, RosterPlayer[]>,
    incomplete: ReadonlySet<string>,
  ) {
    switch (assignment.kind) {
      case "unmatched": {
        return [
          {
            ...itemBase(assignment.replay),
            blueParticipantId: assignment.sides?.blue ?? null,
            matchId: assignment.matchId,
            reason: assignment.reason,
            status: "unmatched",
          },
        ] satisfies StatsImportItem[];
      }

      case "stored": {
        if (incomplete.has(assignment.replay.id)) {
          await this.fillRatingInputs(source, assignment.replay.id);
        }

        return [
          {
            ...itemBase(assignment.replay),
            gameNumber: assignment.gameNumber,
            matchId: assignment.matchId,
            status: "already_imported",
          },
        ] satisfies StatsImportItem[];
      }

      case "matched": {
        const outcome = await this.importGame(source, assignment, rosters);
        const target = { gameNumber: assignment.gameNumber, matchId: assignment.matchId };

        return assignment.segments.map(({ replay, sides }) =>
          outcome === null
            ? ({ ...itemBase(replay), ...target, status: "imported" } satisfies StatsImportItem)
            : ({
                ...itemBase(replay),
                ...target,
                blueParticipantId: sides.blue,
                reason: outcome,
                status: "failed",
              } satisfies StatsImportItem),
        );
      }

      default: {
        const exhaustive: never = assignment;

        return exhaustive satisfies StatsImportItem[];
      }
    }
  }

  private async fillRatingInputs(source: BallchasingSource, replayId: string) {
    try {
      const stats = await source.replayStats(replayId);

      if (stats !== null) {
        await this.games.fillRatingInputs(replayId, stats.players);
      }
    } catch (error) {
      this.reportFailure(error);
    }
  }

  private async importGame(
    source: BallchasingSource,
    { matchId, gameNumber, segments }: MatchedGame,
    rosters: ReadonlyMap<string, RosterPlayer[]>,
  ) {
    const details = await mapSequentially(segments, async ({ replay }) => {
      try {
        return await source.replayStats(replay.id);
      } catch (error) {
        this.reportFailure(error);

        return "fetch_failed" as const;
      }
    });

    if (details.includes("fetch_failed")) {
      return "fetch_failed" satisfies StatsImportFailedReason;
    }

    const fetched = segments.flatMap(({ replay, sides }, index) => {
      const stats = details[index];

      return stats === null || stats === "fetch_failed"
        ? []
        : [
            {
              stats,
              target: {
                ballchasingId: replay.id,
                playedAt: replay.playedAt,
                rocketLeagueId: replay.rocketLeagueId,
                sides,
              },
            } satisfies ReplaySegment,
          ];
    });

    if (fetched.length < segments.length) {
      return "replay_not_ready" satisfies StatsImportFailedReason;
    }

    if (!scoresAgree(segments, fetched)) {
      return "score_mismatch" satisfies StatsImportFailedReason;
    }

    if (!fetched.every(({ stats }) => hasBothTeams(stats))) {
      return "player_mismatch" satisfies StatsImportFailedReason;
    }

    try {
      const links = await this.games.links(fetched.flatMap(({ stats }) => platformAccounts(stats)));

      await this.games.save(
        buildGameRecord(
          { matchId, number: gameNumber, sides: segments[0].sides },
          fetched,
          rosters,
          links,
        ),
      );
    } catch (error) {
      this.reportFailure(error);

      return "save_failed" satisfies StatsImportFailedReason;
    }

    return null satisfies StatsImportFailedReason | null;
  }
}
