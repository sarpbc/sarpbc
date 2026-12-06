import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import type { CompetitionDeletionSummary } from "@sarpbc/types";
import type { DeletionEvent } from "../../domain/competition-deletion";
import type {
  CompetitionDeletionQueries,
  CompetitionDeletionWriter,
} from "../../application/ports";
import { Tournament as TournamentRow } from "./tournament.entity";
import { TournamentEvent as TournamentEventRow } from "./tournament-event.entity";
import { TournamentParticipant as TournamentParticipantRow } from "./tournament-participant.entity";
import { Match as MatchRow } from "./match.entity";
import { MatchResult as MatchResultRow } from "./match-result.entity";
import { BracketLink as BracketLinkRow } from "./bracket-link.entity";
import { PlayerAward as PlayerAwardRow } from "./player-award.entities";
import { TournamentPrize as TournamentPrizeRow } from "./tournament-prize.entities";

const count = z.coerce.number().int().nonnegative();

const summaryRows = z.tuple([
  z.object({
    awards: count,
    circuit_entries: count,
    comments: count,
    game_stats: count,
    games: count,
    lineups: count,
    matches: count,
    participants: count,
    picks: count,
    prizes: count,
    replays: count,
    stats_imports: count,
    streams: count,
    viewerships: count,
  }),
]);

// WARNING: `in ()` is a syntax error, so an empty list becomes `in (null)`, which matches nothing.
const placeholders = (ids: readonly string[]) =>
  ids.length === 0 ? "null" : ids.map(() => "?").join(", ");

const SUMMARY_SQL = (stages: string) => `
  with
    "s" as (select "id" from "tournament" where "id" in (${stages})),
    "m" as (select "id", "streams", "viewership" from "match" where "tournament_id" in (select "id" from "s")),
    "g" as (select "id" from "match_game" where "match_id" in (select "id" from "m")),
    "r" as (select "id" from "match_game_replay" where "game_id" in (select "id" from "g")),
    "e" as (select "streams", "viewership" from "tournament_event" where "id" = ?)
  select
    (select count(*) from "m") as "matches",
    (select count(*) from "g") as "games",
    (select count(*) from "r") as "replays",
    (select count(*) from "match_game_player" where "replay_id" in (select "id" from "r")) as "game_stats",
    (select count(*) from "match_lineup_player" where "match_id" in (select "id" from "m")) as "lineups",
    (select count(*) from "tournament_participant" where "tournament_id" in (select "id" from "s")) as "participants",
    (select count(*) from "tournament_prize" where "tournament_id" in (select "id" from "s")) as "prizes",
    (select count(*) from "player_award" where "tournament_id" in (select "id" from "s")) as "awards",
    (select count(*) from "tournament" where "id" in (select "id" from "s") and jsonb_array_length("streams") > 0)
      + (select count(*) from "m" where jsonb_array_length("streams") > 0)
      + (select count(*) from "e" where jsonb_array_length("streams") > 0) as "streams",
    (select count(*) from "m" where "viewership" is not null)
      + (select count(*) from "e" where "viewership" is not null) as "viewerships",
    (select count(*) from "pickem_choice" where "match_id" in (select "id" from "m")) as "picks",
    (select count(*) from "reply" where "match_id" in (select "id" from "m")) as "comments",
    (select count(*) from "match_stats_import" where "tournament_id" in (select "id" from "s")) as "stats_imports",
    (select count(*) from "circuit_stage" where "tournament_id" in (select "id" from "s")) as "circuit_entries"`;

const toDeletionEvent = (row: TournamentEventRow, stages: TournamentRow[]) =>
  ({
    id: row.id,
    name: row.name,
    pandascoreSerieId: row.pandascoreSerieId,
    stages: stages.map(({ id, name, source, pandascoreId }) => ({
      id,
      name,
      pandascoreId,
      source,
    })),
  }) satisfies DeletionEvent;

export class CompetitionDeletionStore
  implements CompetitionDeletionQueries, CompetitionDeletionWriter
{
  constructor(private readonly em: EntityManager) {}
  async event(id: string) {
    const row = await this.em.findOne(TournamentEventRow, { id });

    if (!row) {
      return null;
    }

    const stages = await this.em.find(
      TournamentRow,
      { event: id },
      { orderBy: { beginAt: "ASC", id: "ASC" } },
    );

    return toDeletionEvent(row, stages);
  }
  async eventOfStage(stageId: string) {
    const stage = await this.em.findOne(TournamentRow, { id: stageId });

    return stage ? await this.event(stage.event.id) : null;
  }
  async summary({ stageIds, eventId }: { stageIds: readonly string[]; eventId: string | null }) {
    const [row] = summaryRows.parse(
      await this.em
        .getConnection()
        .execute(SUMMARY_SQL(placeholders(stageIds)), [...stageIds, eventId]),
    );

    return {
      awards: row.awards,
      circuitEntries: row.circuit_entries,
      comments: row.comments,
      events: eventId === null ? 0 : 1,
      gameStats: row.game_stats,
      games: row.games,
      lineups: row.lineups,
      matches: row.matches,
      participants: row.participants,
      picks: row.picks,
      prizes: row.prizes,
      replays: row.replays,
      stages: stageIds.length,
      statsImports: row.stats_imports,
      streams: row.streams,
      viewerships: row.viewerships,
    } satisfies CompetitionDeletionSummary;
  }
  async matchIds(stageIds: readonly string[]) {
    if (stageIds.length === 0) {
      return [];
    }

    const rows = await this.em.find(
      MatchRow,
      { tournament: { $in: [...stageIds] } },
      { fields: ["id"], orderBy: { id: "ASC" } },
    );

    return rows.map(({ id }) => id);
  }
  async removeBracketLinks(matchIds: readonly string[]) {
    if (matchIds.length > 0) {
      await this.em.nativeDelete(BracketLinkRow, {
        $or: [{ match: { $in: [...matchIds] } }, { previousMatch: { $in: [...matchIds] } }],
      });
    }
  }
  async removeMatchResults(matchIds: readonly string[]) {
    if (matchIds.length > 0) {
      await this.em.nativeDelete(MatchResultRow, { match: { $in: [...matchIds] } });
    }
  }
  async removePicks(matchIds: readonly string[]) {
    if (matchIds.length > 0) {
      await this.em
        .getConnection()
        .execute(`delete from "pickem_choice" where "match_id" in (${placeholders(matchIds)})`, [
          ...matchIds,
        ]);
    }
  }
  async removeMatches(matchIds: readonly string[]) {
    if (matchIds.length > 0) {
      await this.em.nativeDelete(MatchRow, { id: { $in: [...matchIds] } });
    }
  }
  async removeAwards(stageIds: readonly string[]) {
    if (stageIds.length > 0) {
      await this.em.nativeDelete(PlayerAwardRow, { tournament: { $in: [...stageIds] } });
    }
  }
  async removePrizes(stageIds: readonly string[]) {
    if (stageIds.length > 0) {
      await this.em.nativeDelete(TournamentPrizeRow, { tournament: { $in: [...stageIds] } });
    }
  }
  async removeParticipants(stageIds: readonly string[]) {
    if (stageIds.length > 0) {
      await this.em.nativeDelete(TournamentParticipantRow, { tournament: { $in: [...stageIds] } });
    }
  }
  async removeStages(stageIds: readonly string[]) {
    if (stageIds.length > 0) {
      await this.em.nativeDelete(TournamentRow, { id: { $in: [...stageIds] } });
    }
  }
}
