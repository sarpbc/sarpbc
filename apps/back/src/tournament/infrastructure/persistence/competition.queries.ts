import { EntityManager } from "@mikro-orm/postgresql";
import type { FilterQuery } from "@mikro-orm/core";
import { MATCH_LIVE_WINDOW_MS } from "@sarpbc/utils";
import type { DataSource } from "@sarpbc/types";
import type { EntityRef } from "../../../common/domain/entity-ref";
import { League } from "./league.entity";
import { Match } from "./match.entity";
import { Tournament } from "./tournament.entity";
import { TournamentParticipant } from "./tournament-participant.entity";
import {
  MATCH_TOURNAMENT_POPULATE,
  TOURNAMENT_POPULATE,
  WON_POPULATE,
  toLeague,
  toMatch,
  toTournament,
} from "./competition.mapper";
import { stageFilter } from "./stage-filter";
import type {
  AnniversaryDay,
  TournamentQueries,
  MatchQueries,
  TeamTenure,
} from "../../application/ports";
import type { TournamentListOptions } from "../../application/inputs";
import type {
  MatchListKind,
  MatchListQueryOptions,
  MatchListScopeFilters,
} from "../../application/match/match-list-filters";

const onDay = (column: string) =>
  `extract(month from ${column} at time zone ?) = ? AND extract(day from ${column} at time zone ?) = ? AND extract(year from ${column} at time zone ?) < ?`;

const terminalBracketMatch = (alias: string) =>
  `EXISTS (SELECT 1 FROM bracket_link fed WHERE fed.match_id = ${alias}.id) AND NOT EXISTS (SELECT 1 FROM bracket_link feeds WHERE feeds.previous_match_id = ${alias}.id)`;

const TOURNAMENT_DETAIL_POPULATE = [
  ...TOURNAMENT_POPULATE,
  "matches.participants.team",
  "matches.participants.players",
  "matches.previousMatches",
  "matches.results",
  "matches.winner",
] as const;

const MATCH_LIST_POPULATE = [
  ...MATCH_TOURNAMENT_POPULATE,
  "participants.team",
  "participants.players",
  "results",
  "previousMatches.previousMatch.participants.team",
  "previousMatches.previousMatch.participants.players",
] as const;

const MATCH_DETAIL_POPULATE = [
  ...MATCH_LIST_POPULATE,
  "results.participant",
  "winner",
  "winner.team",
  "winner.players",
] as const;

const notStartgg = { $ne: "startgg" } satisfies { $ne: DataSource };

const present = (value: string | undefined) => value !== undefined && value !== "";

const scopeFilter = (scope: MatchListScopeFilters) => {
  const tournament = {
    ...(present(scope.tournamentId) && { id: scope.tournamentId }),
    ...(present(scope.leagueId) && { league: { id: scope.leagueId } }),
    ...(scope.redistributableOnly === true && { source: notStartgg }),
  };

  return {
    ...(Object.keys(tournament).length > 0 && { tournament }),
    ...((present(scope.teamId) || scope.playerIds) && {
      participants: {
        ...(present(scope.teamId) && { team: { id: scope.teamId } }),
        ...(scope.playerIds && { players: { id: { $in: scope.playerIds } } }),
      },
    }),
    ...(scope.redistributableOnly === true && { source: notStartgg }),
  } satisfies FilterQuery<Match>;
};

const kindFilter = (kind: MatchListKind, todayOnly: boolean) => {
  const now = new Date();

  switch (kind) {
    case "upcoming": {
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);

      return {
        orderBy: { beginAt: "ASC" } as const,
        where: { beginAt: todayOnly ? { $gte: now, $lte: endOfDay } : { $gte: now } },
      };
    }

    case "live": {
      const startOfDay = new Date(now);
      startOfDay.setHours(0, 0, 0, 0);
      const windowStart = new Date(now.getTime() - MATCH_LIVE_WINDOW_MS);
      const since = todayOnly && startOfDay > windowStart ? startOfDay : windowStart;

      return {
        orderBy: { beginAt: "ASC" } as const,
        where: { beginAt: { $gte: since, $lte: now }, endAt: null },
      };
    }

    case "results": {
      return { orderBy: { endAt: "DESC" } as const, where: { endAt: { $ne: null } } };
    }

    default: {
      const unreachable: never = kind;

      return unreachable;
    }
  }
};

const listQuery = (
  kind: MatchListKind,
  { limit, offset = 0, todayOnly = false, ...scope }: MatchListQueryOptions,
) => {
  const { orderBy, where } = kindFilter(kind, todayOnly);

  return {
    options: { limit, offset, orderBy, populate: [...MATCH_LIST_POPULATE] },
    where: { ...where, ...scopeFilter(scope) },
  };
};

export class CompetitionQueries implements TournamentQueries, MatchQueries {
  constructor(private readonly em: EntityManager) {}
  async find({ limit, offset = 0, ...filters }: TournamentListOptions) {
    const [rows, count] = await this.em.findAndCount(Tournament, stageFilter(filters), {
      limit,
      offset,
      orderBy: { beginAt: "DESC" },
      populate: [...TOURNAMENT_POPULATE],
    });

    return [rows.map(toTournament), count] satisfies [ReturnType<typeof toTournament>[], number];
  }
  async searchByName({
    name,
    limit = 25,
    offset = 0,
  }: {
    name: string;
    limit?: number;
    offset?: number;
  }) {
    const rows = await this.em.find(
      Tournament,
      name === ""
        ? {}
        : {
            $or: [{ name: { $ilike: `%${name}%` } }, { league: { name: { $ilike: `%${name}%` } } }],
          },
      { limit, offset, orderBy: { beginAt: "DESC" }, populate: [...TOURNAMENT_POPULATE] },
    );

    return rows.map(toTournament);
  }
  async findById(id: string) {
    const row = await this.em.findOne(
      Tournament,
      { id },
      { populate: [...TOURNAMENT_DETAIL_POPULATE] },
    );

    return row ? toTournament(row) : null;
  }
  async findByPandascoreId(id: number) {
    const row = await this.em.findOne(
      Tournament,
      { pandascoreId: id },
      { populate: [...TOURNAMENT_POPULATE] },
    );

    return row ? toTournament(row) : null;
  }
  async findPandascoreWithoutMatches() {
    return await this.em.find(
      Tournament,
      { matches: { $none: {} }, pandascoreId: { $ne: null }, source: "pandascore" },
      { fields: ["id", "name"], orderBy: { beginAt: "DESC" } },
    );
  }
  async findPandascoreActive(options: { beginsBefore: Date; beganAfter: Date; endsAfter: Date }) {
    return await this.em.find(
      Tournament,
      {
        $or: [{ endAt: null }, { endAt: { $gte: options.endsAfter } }],
        beginAt: { $gte: options.beganAfter, $lte: options.beginsBefore },
        pandascoreId: { $ne: null },
        source: "pandascore",
      },
      { fields: ["id"] },
    );
  }
  async knownPandascoreIds() {
    const rows = await this.em.find(
      Tournament,
      { pandascoreId: { $ne: null } },
      { fields: ["pandascoreId"] },
    );

    return new Set(rows.flatMap((r) => (r.pandascoreId === null ? [] : [r.pandascoreId])));
  }
  async leagues({ limit, offset = 0 }: { limit: number; offset?: number }) {
    const rows = await this.em.find(League, {}, { limit, offset, orderBy: { name: "ASC" } });

    return rows.map(toLeague);
  }
  private async tournamentsByParticipants(where: FilterQuery<TournamentParticipant>) {
    const participants = await this.em.find(TournamentParticipant, where, {
      populate: [
        "team",
        "players",
        "tournament.league",
        "tournament.event",
        "tournament.winner.team",
        "tournament.winner.players",
      ],
    });

    return [
      ...new Map(participants.map((p) => [p.tournament.id, toTournament(p.tournament)])).values(),
    ];
  }
  async getTournamentsByPlayer(id: string) {
    return await this.tournamentsByParticipants({ players: { id } });
  }
  async getTournamentsByTeam(id: string) {
    return await this.tournamentsByParticipants({ team: { id } });
  }
  async getTournamentsByTeamTenures(tenures: TeamTenure[]) {
    if (tenures.length === 0) {
      return [];
    }

    return await this.tournamentsByParticipants({
      $or: tenures.map(({ teamId, from, to }) => ({
        team: { id: teamId },
        tournament: { beginAt: to ? { $gte: from, $lte: to } : { $gte: from } },
      })),
    });
  }
  private async stagesWon(where: FilterQuery<Tournament>) {
    const rows = await this.em.find(Tournament, where, {
      orderBy: { endAt: "DESC" },
      populate: [...WON_POPULATE],
    });

    return rows.map(toTournament);
  }
  async getTournamentsWonByPlayer(id: string) {
    return await this.stagesWon({ winner: { players: { id } } });
  }
  async getTournamentsWonByTeam(id: string) {
    return await this.stagesWon({ winner: { team: { id } } });
  }
  async wonOnDay(day: AnniversaryDay) {
    const ids = await this.idsOnDay(
      `SELECT t.id FROM tournament t
       WHERE t.winner_id IS NOT NULL AND ${onDay("t.end_at")}`,
      day,
    );

    return ids.length === 0 ? [] : await this.stagesWon({ id: { $in: ids } });
  }
  async finalsOnDay(day: AnniversaryDay) {
    const ids = await this.idsOnDay(
      `SELECT m.id FROM match m JOIN tournament t ON t.id = m.tournament_id
       WHERE t.has_bracket AND m.winner_id = t.winner_id AND ${onDay("m.end_at")}
         AND ${terminalBracketMatch("m")}
         AND (SELECT count(*) FROM match f
              WHERE f.tournament_id = t.id AND f.winner_id = t.winner_id
                AND ${terminalBracketMatch("f")}) = 1`,
      day,
    );

    return ids.length === 0
      ? []
      : await this.matchesBy({ id: { $in: ids } }, { endAt: "DESC" }, "winner");
  }
  private async idsOnDay(query: string, { month, day, timeZone, beforeYear }: AnniversaryDay) {
    const rows: { id: string }[] = await this.em
      .getConnection()
      .execute(query, [timeZone, month, timeZone, day, timeZone, beforeYear]);

    return rows.map(({ id }) => id);
  }
  async list(kind: MatchListKind, options: MatchListQueryOptions) {
    const { where, options: query } = listQuery(kind, options);
    const [rows, count] = await this.em.findAndCount(Match, where, query);

    return [rows.map(toMatch), count] satisfies [ReturnType<typeof toMatch>[], number];
  }
  async page(kind: MatchListKind, options: MatchListQueryOptions) {
    const { where, options: query } = listQuery(kind, options);

    const rows = await this.em.find(Match, where, query);

    return rows.map(toMatch);
  }
  async byIds(ids: string[]) {
    const rows = await this.em.find(
      Match,
      { id: { $in: ids } },
      { populate: [...MATCH_LIST_POPULATE] },
    );

    return rows.map(toMatch);
  }
  async recentlyEnded({ limit, minutesAgo }: { limit: number; minutesAgo: number }) {
    const rows = await this.em.find(
      Match,
      { endAt: { $gte: new Date(Date.now() - minutesAgo * 60 * 1000), $ne: null } },
      { limit, orderBy: { endAt: "DESC" }, populate: [...MATCH_LIST_POPULATE] },
    );

    return rows.map(toMatch);
  }
  async detail(ref: EntityRef) {
    const row = await this.em.findOne(
      Match,
      ref.kind === "publicId" ? { publicId: ref.value } : { id: ref.value },
      { populate: [...MATCH_DETAIL_POPULATE] },
    );

    return row ? toMatch(row) : null;
  }
  async recentByTeam({
    teamId,
    excludeMatchId,
    limit,
  }: {
    teamId: string;
    excludeMatchId: string;
    limit: number;
  }) {
    return await this.latestFinished(
      { id: { $ne: excludeMatchId }, participants: { $some: { team: { id: teamId } } } },
      limit,
    );
  }
  async betweenTeams({
    teamAId,
    teamBId,
    excludeMatchId,
    limit,
  }: {
    teamAId: string;
    teamBId: string;
    excludeMatchId: string;
    limit: number;
  }) {
    return await this.latestFinished(
      {
        $and: [
          { participants: { $some: { team: { id: teamAId } } } },
          { participants: { $some: { team: { id: teamBId } } } },
        ],
        id: { $ne: excludeMatchId },
      },
      limit,
    );
  }
  // WARNING: a narrow id query first; filtering the populated join directly makes Postgres join every match.
  private async latestFinished(where: FilterQuery<Match>, limit: number) {
    const page = await this.em.find(
      Match,
      { $and: [where, { endAt: { $ne: null } }] },
      { fields: ["id"], limit, orderBy: { endAt: "DESC" } },
    );

    if (page.length === 0) {
      return [];
    }

    const rows = await this.em.find(
      Match,
      { id: { $in: page.map(({ id }) => id) } },
      { orderBy: { endAt: "DESC" }, populate: [...MATCH_DETAIL_POPULATE] },
    );

    return rows.map(toMatch);
  }
  private async matchesBy(
    where: FilterQuery<Match>,
    orderBy: { beginAt: "ASC" } | { endAt: "DESC" },
    ...winner: ("winner" | "winner.team" | "winner.players")[]
  ) {
    const rows = await this.em.find(Match, where, {
      orderBy,
      populate: [...MATCH_LIST_POPULATE, ...winner],
    });

    return rows.map(toMatch);
  }
  async byPlayer(id: string) {
    return await this.matchesBy(
      { participants: { players: { id } } },
      { beginAt: "ASC" },
      "winner",
    );
  }
  async byTeam(id: string) {
    return await this.matchesBy({ participants: { team: { id } } }, { beginAt: "ASC" }, "winner");
  }
  async byTournament(id: string) {
    return await this.matchesBy(
      { tournament: { id } },
      { beginAt: "ASC" },
      "winner.team",
      "winner.players",
    );
  }
}
