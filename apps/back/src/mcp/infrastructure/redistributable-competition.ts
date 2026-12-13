import type { DataSource } from "@sarpbc/types";
import { isRedistributable } from "../../common/domain/data-source";
import { parseEntityRef } from "../../common/domain/entity-ref";
import type { GameStatsStore } from "../../match-stats/application/ports";
import { isRedistributableMatch } from "./mappers";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { TournamentPlayerStatsService } from "../../match-stats/application/tournament-player-stats.service";
import type { ManualCatalogService } from "../../tournament/application/manual-catalog.service";
import type { MatchService } from "../../tournament/application/match/match.service";
import type { MatchLineupService } from "../../tournament/application/match/match-lineup.service";
import type { MatchListKind } from "../../tournament/application/match/match-list-filters";
import type {
  EventListing,
  EventQueries,
  TournamentQueries,
} from "../../tournament/application/ports";
import type { PlayerAwardService } from "../../tournament/application/player-award.service";
import type { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";

export interface RedistributableCompetitionServices {
  tournaments: Pick<
    TournamentQueries,
    | "find"
    | "findById"
    | "getTournamentsByPlayer"
    | "getTournamentsByTeam"
    | "getTournamentsWonByPlayer"
    | "getTournamentsWonByTeam"
  >;
  events: Pick<EventQueries, "list">;
  catalogService: Pick<ManualCatalogService, "findEvent">;
  matchService: Pick<
    MatchService,
    "list" | "findDetail" | "getMatchesByPlayer" | "getMatchesByTeam"
  >;
  tournamentPrizeService: Pick<
    TournamentPrizeService,
    "findByTournamentId" | "teamEarnings" | "playerEarnings"
  >;
  playerAwardService: Pick<PlayerAwardService, "findByTournamentId" | "findByPlayerId">;
  gameStats: Pick<GameStatsStore, "byMatch">;
  matchLineupService: Pick<MatchLineupService, "find">;
  tournamentPlayerStatsService: Pick<TournamentPlayerStatsService, "forStages">;
}

// WARNING: an event whose stages all come from start.gg is hidden, but one without stages stays visible for staff to reuse.
const isHiddenEvent = ({ stages }: EventListing) =>
  stages.length > 0 && !stages.some((stage) => isRedistributable(stage.source));

const redistributable = <Item extends { source: DataSource }>(items: readonly Item[]) =>
  items.filter(({ source }) => isRedistributable(source));

const matchNotFound = (ref: string) =>
  new NotFoundError(`Match "${ref}" was not found. Use get_tournament or get_matches to find it.`);

export const tournamentNotFound = (id: string) =>
  new NotFoundError(
    `Tournament "${id}" was not found. Use get_tournaments to list available events.`,
  );

/** The only way read tools reach competition data: every query already excludes start.gg. */
export const redistributableCompetition = (services: RedistributableCompetitionServices) => {
  const {
    tournaments: tournamentQueries,
    events: eventQueries,
    catalogService,
    matchService,
    tournamentPrizeService,
    playerAwardService,
    matchLineupService,
    tournamentPlayerStatsService,
    gameStats,
  } = services;

  const tournament = async (id: string) => {
    const found = await tournamentQueries.findById(id);

    if (!found || !isRedistributable(found.source)) {
      throw tournamentNotFound(id);
    }

    return found;
  };

  const event = async (idOrSlug: string) => {
    const listing = await catalogService.findEvent(idOrSlug);

    if (isHiddenEvent(listing)) {
      throw new NotFoundError(`Event "${idOrSlug}" was not found.`);
    }

    return listing;
  };

  return {
    event,

    async eventPlayerStats(idOrSlug: string) {
      const { stages } = await event(idOrSlug);

      return await tournamentPlayerStatsService.forStages(stages);
    },

    async events(options: { activeOnly: boolean; limit: number; offset: number }) {
      return await eventQueries.list({ ...options, redistributableOnly: true });
    },

    async match(ref: string) {
      const parsed = parseEntityRef(ref);

      if (parsed === null) {
        throw matchNotFound(ref);
      }

      const found = await matchService.findDetail(parsed);

      if (!isRedistributableMatch(found)) {
        throw matchNotFound(ref);
      }

      return { games: await gameStats.byMatch(found.id), match: found };
    },

    async matchLineups(matchId: string) {
      const { source, lineups } = await matchLineupService.find(matchId);

      if (!isRedistributable(source)) {
        throw new NotFoundError(`Match "${matchId}" was not found.`);
      }

      return lineups;
    },

    async matches(kind: MatchListKind, limit: number) {
      return await matchService.list(kind, { limit, redistributableOnly: true });
    },

    async playerEarnings(playerId: string) {
      return await tournamentPrizeService.playerEarnings(playerId, { redistributableOnly: true });
    },

    async playerHistory(playerId: string) {
      const [tournaments, trophies, awards, matches] = await Promise.all([
        tournamentQueries.getTournamentsByPlayer(playerId),
        tournamentQueries.getTournamentsWonByPlayer(playerId),
        playerAwardService.findByPlayerId(playerId),
        matchService.getMatchesByPlayer(playerId),
      ]);

      return {
        awards: awards.filter((award) => isRedistributable(award.tournament.source)),
        matches: matches.filter(isRedistributableMatch),
        tournaments: redistributable(tournaments),
        trophies: redistributable(trophies),
      };
    },

    async prizeDistribution(tournamentId: string) {
      const distribution = await tournamentPrizeService.findByTournamentId(tournamentId);

      if (!isRedistributable(distribution.source)) {
        throw tournamentNotFound(tournamentId);
      }

      return distribution;
    },

    async teamEarnings(teamId: string) {
      return await tournamentPrizeService.teamEarnings(teamId, { redistributableOnly: true });
    },

    async teamHistory(teamId: string) {
      const [tournaments, trophies, matches] = await Promise.all([
        tournamentQueries.getTournamentsByTeam(teamId),
        tournamentQueries.getTournamentsWonByTeam(teamId),
        matchService.getMatchesByTeam(teamId),
      ]);

      return {
        matches: matches.filter(isRedistributableMatch),
        tournaments: redistributable(tournaments),
        trophies: redistributable(trophies),
      };
    },

    tournament,

    async tournamentAwards(tournamentId: string) {
      await tournament(tournamentId);

      return await playerAwardService.findByTournamentId(tournamentId);
    },

    async tournamentPlayerStats(tournamentId: string) {
      return await tournamentPlayerStatsService.forStages([await tournament(tournamentId)]);
    },

    async tournaments(options: { activeOnly: boolean; limit: number }) {
      const [found] = await tournamentQueries.find({
        ...options,
        offset: 0,
        redistributableOnly: true,
      });

      return found;
    },
  };
};

export type RedistributableCompetition = ReturnType<typeof redistributableCompetition>;
