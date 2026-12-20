import { z } from "zod";
import type {
  StatsImportItem,
  StatsImportUnmatchedReason,
  StatsPlayerAccounts,
} from "@sarpbc/types";
import type { ManualGameService } from "../../../match-stats/application/manual-game.service";
import type { ReplayAnalysisService } from "../../../match-stats/application/replay-analysis.service";
import type { StatsImportService } from "../../../match-stats/application/stats-import.service";
import type { StatsPlayerLinkService } from "../../../match-stats/application/stats-player-link.service";
import type { StatsImport } from "../../../match-stats/domain/stats-import";
import { attachReplayFields } from "../../../match-stats/infrastructure/http/dto/attach-replay.dto";
import {
  linkStatsPlayerFields,
  splitLinkInput,
} from "../../../match-stats/infrastructure/http/dto/link-stats-player.dto";
import { queueReplayAnalysisFields } from "../../../match-stats/infrastructure/http/dto/replay-analysis.dto";
import { setStatsGroupFields } from "../../../match-stats/infrastructure/http/dto/set-stats-group.dto";
import { defineTool } from "../define-tool";
import { describeFields, matchIdField } from "./tool-input";

const OUTSIDE_EVENT_REASONS: readonly StatsImportUnmatchedReason[] = [
  "unknown_teams",
  "outside_match_window",
];

const isOutsideEvent = (item: StatsImportItem) =>
  item.status === "unmatched" && OUTSIDE_EVENT_REASONS.includes(item.reason);

export const summarizeStatsImport = (statsImport: StatsImport, includeOutsideEvent: boolean) => {
  const counts = { already_imported: 0, failed: 0, imported: 0, unmatched: 0 };
  const outsideEvent = Object.fromEntries(OUTSIDE_EVENT_REASONS.map((reason) => [reason, 0]));

  for (const item of statsImport.items) {
    counts[item.status] += 1;

    if (item.status === "unmatched" && isOutsideEvent(item)) {
      outsideEvent[item.reason] += 1;
    }
  }

  return {
    counts,
    createdAt: statsImport.createdAt.toISOString(),
    error: statsImport.error,
    finishedAt: statsImport.finishedAt?.toISOString() ?? null,
    groupId: statsImport.groupId,
    id: statsImport.id,
    outsideEvent,
    outsideEventReplays: includeOutsideEvent ? statsImport.items.filter(isOutsideEvent) : null,
    progress: { processed: statsImport.processed, total: statsImport.total },
    status: statsImport.status,
    toReview: statsImport.items.filter(
      (item) => (item.status === "unmatched" || item.status === "failed") && !isOutsideEvent(item),
    ),
  };
};

const filterAccounts = (accounts: StatsPlayerAccounts, includeLinked: boolean) =>
  includeLinked
    ? accounts
    : { ...accounts, players: accounts.players.filter((account) => account.player === null) };

const importStatus = (statsImport: StatsImport | null | undefined) =>
  statsImport ? { id: statsImport.id, status: statsImport.status } : null;

export interface GameStatsToolServices {
  statsImportService: Pick<StatsImportService, "setGroup" | "request" | "state">;
  statsPlayerLinkService: Pick<StatsPlayerLinkService, "accounts" | "link">;
  manualGameService: Pick<ManualGameService, "attach" | "appendReplay" | "remove" | "removeReplay">;
  replayAnalysisService: Pick<ReplayAnalysisService, "progress" | "queue">;
}

export const gameStatsTools = ({
  statsImportService,
  statsPlayerLinkService,
  manualGameService,
  replayAnalysisService,
}: GameStatsToolServices) => {
  const tournamentId = z.string().min(1).describe("Tournament UUID from get_tournaments.");
  const eventId = z.string().min(1).describe("Event UUID from get_event or list_events.");

  return [
    defineTool({
      description:
        "Set the Ballchasing group of an event, or clear it with null. The group's folders (days, group stage, playoffs) are all read, and each replay is matched to a match of any stage of the event. Setting it imports every finished match right away; afterwards the API imports each match once it is decided and retries recent matches without stats every 15 minutes, for replays uploaded late. Clearing it stops the automatic import and keeps the stats already stored.",
      handler: async ({ eventId: id, group }) => {
        const sync = await statsImportService.setGroup(id, group);

        return {
          entityId: id,
          result: { groupId: sync.groupId, import: importStatus(sync.imports[0]) },
        };
      },
      input: {
        eventId,
        ...describeFields(setStatsGroupFields, {
          group: "Ballchasing group link (https://ballchasing.com/group/…) or group id, or null.",
        }),
      },
      name: "set_game_stats_group",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Import the event's Ballchasing group now, without waiting for the automatic import. The import runs in the background: poll get_game_stats_import until its status is completed or failed. Already stored games are skipped, and replays staff removed stay out. Fails when the event has no group or an import is already running for it.",
      handler: async ({ eventId: id }) => {
        const statsImport = await statsImportService.request(id);

        return {
          entityId: statsImport.id,
          result: { groupId: statsImport.groupId, id: statsImport.id, status: statsImport.status },
        };
      },
      input: { eventId },
      name: "import_game_stats",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "An event's Ballchasing group and its latest stats import: status, progress, counts per outcome and the replays staff should review (unmatched or failed, with matchId when known and the reason). Replays that fit no match of the event (unknown_teams, outside_match_window) are only counted in outsideEvent unless includeOutsideEvent is true. Fix a reviewable replay with attach_replay_to_game, or leave it when the reason is expected (match_not_finished waits for the result and is imported automatically; excluded_by_staff was removed on purpose). Returns import null when the event has none.",
      handler: async ({ eventId: id, includeOutsideEvent }) => {
        const { groupId, imports } = await statsImportService.state(id);
        const [latest]: (StatsImport | undefined)[] = imports;

        return {
          groupId,
          import:
            latest === undefined
              ? null
              : summarizeStatsImport(latest, includeOutsideEvent ?? false),
        };
      },
      input: {
        eventId,
        includeOutsideEvent: z
          .boolean()
          .optional()
          .describe("Also list the replays counted in outsideEvent. Defaults to false."),
      },
      name: "get_game_stats_import",
      permission: "tournaments.manage",
    }),

    defineTool({
      description:
        "Game accounts (platform and platform id from Ballchasing) in a tournament's stats that are not linked to a sarpbc.org player, with their latest in-game name, team and game count, plus every roster of the tournament. Pass includeLinked to also list linked accounts with their player, to correct a wrong link. Link one with link_game_player.",
      handler: async ({ tournamentId: id, includeLinked }) =>
        filterAccounts(await statsPlayerLinkService.accounts(id), includeLinked ?? false),
      input: {
        includeLinked: z
          .boolean()
          .optional()
          .describe("Also list accounts already linked, with their player. Defaults to false."),
        tournamentId,
      },
      name: "list_unlinked_game_players",
      permission: "tournaments.manage",
    }),

    defineTool({
      description:
        "Link a game account to a sarpbc.org player from any roster of the tournament, stand-ins from another team included. Without matchId, replaces the account's link: later imports use it, and every stat row of the account in all tournaments that was unlinked or tied to the previously linked player is repointed; rows tied to another player stay. With matchId (and optionally gameNumber), only the account's rows in that match or game are repointed and its link is kept, for LAN PCs whose Steam account several players shared. Imports already name the roster player by in-game name when a link points to a player off that side's roster. Returns the number of rows repointed.",
      handler: async ({ tournamentId: id, ...input }) => {
        const { link, scope } = splitLinkInput(input);
        const linkedRows = await statsPlayerLinkService.link(id, link, scope);

        return { entityId: link.playerId, result: { link: input, linkedRows } };
      },
      input: {
        tournamentId,
        ...describeFields(linkStatsPlayerFields, {
          gameNumber:
            "Game number in the match, starting at 1, to link the account in that game only. Needs matchId.",
          matchId:
            "Match UUID to link the account in that match only, keeping its link everywhere else.",
          platform: "Platform from list_unlinked_game_players (e.g. steam, epic).",
          platformId: "Platform id from list_unlinked_game_players.",
          playerId: "Player UUID from one of the tournament's rosters.",
        }),
      },
      name: "link_game_player",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Attach a Ballchasing replay to one game of a match as a staff override, when the import refused or misplaced it. Skips the import's team, date and series rules, but refuses a match outside the tournament, a blue side that is not one of the match's two participants, a game number below 1 or above the format, a number that already has stats, a replay already attached anywhere (the error says where) and a replay Ballchasing has not processed. With addSegment true, the replay is added after the last replay of that existing game instead, for a game cut by a crash and restarted, with no score check; the game must have stats. Players are linked like in the import. Attaching a replay staff removed clears its removal.",
      handler: async ({ tournamentId: id, addSegment, ...input }) => {
        const game =
          addSegment === true
            ? await manualGameService.appendReplay(
                id,
                { matchId: input.matchId, number: input.gameNumber },
                { blueParticipantId: input.blueParticipantId, replay: input.replay },
              )
            : await manualGameService.attach(id, input);

        return { entityId: game.matchId, result: game };
      },
      input: {
        addSegment: z
          .boolean()
          .optional()
          .describe(
            "Add the replay to the existing game instead of creating it, when a crash split the game over several replays. Defaults to false.",
          ),
        tournamentId,
        ...describeFields(attachReplayFields, {
          blueParticipantId:
            "Tournament participant UUID of the side that played blue in this replay: a team, or the player (1v1) or duo (2v2) of a participant without a team.",
          gameNumber: "Game number in the series, starting at 1.",
          matchId: "Match UUID from get_tournament or get_game_stats_import.",
          replay: "Ballchasing replay link (https://ballchasing.com/replay/…) or replay id.",
        }),
      },
      name: "attach_replay_to_game",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Remove one game's stats from a match, with its player rows. Its replay is excluded, so later imports report it as excluded_by_staff instead of attaching it again; attach_replay_to_game clears the exclusion. Returns the removed game.",
      handler: async ({ tournamentId: id, matchId, gameNumber }) => {
        const game = await manualGameService.remove(id, matchId, gameNumber);

        return { entityId: game.matchId, result: game };
      },
      input: {
        gameNumber: z.number().int().min(1).describe("Game number to remove."),
        matchId: matchIdField,
        tournamentId,
      },
      name: "remove_match_game",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Remove one replay from a game split over several replays, with its player rows. The replay is excluded like a removed game; the game keeps its other replays. Refuses the game's only replay: remove the game with remove_match_game instead. Returns the game as it now stands.",
      handler: async ({ tournamentId: id, matchId, gameNumber, replay }) => {
        const game = await manualGameService.removeReplay(
          id,
          { matchId, number: gameNumber },
          replay,
        );

        return { entityId: game.matchId, result: game };
      },
      input: {
        gameNumber: z.number().int().min(1).describe("Game number of the replay."),
        matchId: matchIdField,
        replay: z
          .string()
          .trim()
          .min(1)
          .max(500)
          .describe("Ballchasing replay link (https://ballchasing.com/replay/…) or replay id."),
        tournamentId,
      },
      name: "remove_game_replay",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Queue the stored replays of an event for the replay worker, which downloads each file once, keeps it in storage and measures touches, possession, boost, speed and positioning per player. Replays without a job and failed ones are queued; with reanalyse true, analysed replays are measured again from the stored file. Jobs run oldest queue first, so queue events in the order to finish them. Returns the event's progress; poll get_replay_analysis.",
      handler: async ({ eventId: id, reanalyse }) => ({
        entityId: id,
        result: await replayAnalysisService.queue(id, reanalyse),
      }),
      input: {
        eventId,
        ...describeFields(queueReplayAnalysisFields, {
          reanalyse: "Also measure replays already analysed again, after a parser change.",
        }),
      },
      name: "queue_replay_analysis",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "The replay worker's progress over an event's stored replays: how many are not queued, queued, running, done or failed, the replay files kept in storage and their size, and the latest failures with their match, game number and error.",
      handler: async ({ eventId: id }) => await replayAnalysisService.progress(id),
      input: { eventId },
      name: "get_replay_analysis",
      permission: "tournaments.manage",
    }),
  ];
};
