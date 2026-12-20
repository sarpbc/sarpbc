import { CONTRACT_ROLES, TRANSFER_TYPES } from "@sarpbc/types";
import { DEFAULT_PAGE_SIZE } from "@sarpbc/utils";
import { z } from "zod";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import type { NewsService } from "../../../news/application/news.service";
import type { ContractService } from "../../../roster/application/contract.service";
import type { PlayerService } from "../../../roster/application/player.service";
import type { TeamService } from "../../../roster/application/team.service";
import type { TransferService } from "../../../roster/application/transfer.service";
import { mapTransfer } from "../../../roster/infrastructure/http/transfer.mapper";
import type { Match } from "../../../tournament/domain/match";
import type { Tournament } from "../../../tournament/domain/tournament";
import { defineTool } from "../define-tool";
import {
  mapCareer,
  mapMatchListResponse,
  mapNewsAdminArticle,
  mapNewsListItem,
  mapPlayerSummary,
  mapTeamAlias,
  mapTeamSummary,
  mapTournamentDetail,
  mapTournamentListItem,
} from "../mappers";
import type { RedistributableCompetition } from "../redistributable-competition";
import { requireByIdOrSlug } from "./find-by-id-or-slug";
import { PLAYER_TAG, TEAM_TAG } from "./news-syntax";
import { SEARCH_LIMIT, idOrSlugField, listLimit, matchIdField, stageIdField } from "./tool-input";

export interface ReadToolServices {
  playerService: Pick<PlayerService, "find" | "findById" | "findBySlug">;
  teamService: Pick<TeamService, "find" | "findById" | "findBySlug">;
  contractService: Pick<ContractService, "getContractsByPlayer">;
  newsService: Pick<NewsService, "findAll" | "findOneAdminByIdOrSlug">;
  transferService: Pick<TransferService, "findAndCount">;
  competition: RedistributableCompetition;
}

const latestFirst = (matches: Match[], limit: number) =>
  matches
    .toSorted((a, b) => (b.beginAt?.getTime() ?? 0) - (a.beginAt?.getTime() ?? 0))
    .slice(0, limit)
    .map(mapMatchListResponse);

const history = (
  {
    tournaments,
    trophies,
    matches,
  }: { tournaments: Tournament[]; trophies: Tournament[]; matches: Match[] },
  limit: number,
) => ({
  matches: latestFirst(matches, limit),
  matchesTotal: matches.length,
  tournaments: tournaments.map(mapTournamentListItem),
  trophies: trophies.map(mapTournamentListItem),
});

const HISTORY_NOTE =
  "tournaments lists every stage played and trophies the stages won; matches are the latest series first. start.gg tournaments and matches are left out.";

export const readTools = ({
  playerService,
  teamService,
  contractService,
  newsService,
  transferService,
  competition,
}: ReadToolServices) => [
  defineTool({
    description: `Search Rocket League players by name. Returns matching players with id, slug, team, and public profile URL. When drafting news, use the slug in \`${PLAYER_TAG}\`.`,
    handler: async ({ query }) => {
      const players = await playerService.find({ limit: SEARCH_LIMIT, name: query, offset: 0 });

      return players.map(mapPlayerSummary);
    },
    input: {
      query: z.string().min(1).describe("Player name or partial name to search for."),
    },
    name: "search_players",
  }),

  defineTool({
    description: `Search Rocket League teams by current or former name. Returns matching teams with id, slug, dated former names, and public profile URL. A former name found here is the same team: never create or merge a team for a rebrand. When drafting news, use the slug in \`${TEAM_TAG}\`.`,
    handler: async ({ query }) => {
      const teams = await teamService.find({ limit: SEARCH_LIMIT, name: query, offset: 0 });

      return teams.map(mapTeamSummary);
    },
    input: {
      query: z.string().min(1).describe("Team name or partial name to search for."),
    },
    name: "search_teams",
  }),

  defineTool({
    description:
      "Get a player profile by slug or UUID. Returns core player fields, current team, and the public profile URL.",
    handler: async ({ idOrSlug }) =>
      mapPlayerSummary(await requireByIdOrSlug(playerService, idOrSlug, "Player")),
    input: { idOrSlug: idOrSlugField("Player", "zen-rl") },
    name: "get_player",
  }),

  defineTool({
    description:
      "List a player's contracts, past and current, oldest first, with their player or staff role and sources. Read it before create_contract or update_contract so a period is not recorded twice.",
    handler: async ({ idOrSlug }) => {
      const player = await requireByIdOrSlug(playerService, idOrSlug, "Player");

      return mapCareer(player, await contractService.getContractsByPlayer(player.id));
    },
    input: { idOrSlug: idOrSlugField("Player", "zen-rl") },
    name: "list_contracts",
  }),

  defineTool({
    description:
      "Get a team profile by slug or UUID, including the current roster when available and its dated former names (formerNames).",
    handler: async ({ idOrSlug }) =>
      mapTeamSummary(await requireByIdOrSlug(teamService, idOrSlug, "Team")),
    input: { idOrSlug: idOrSlugField("Team") },
    name: "get_team",
  }),

  defineTool({
    description:
      "List a team's dated former names (rebrands and sponsor names), oldest first, with their period, source, optional logo and optional PandaScore team id. Past tournaments and matches show the name in force on their date. Read it before add_team_alias or update_team_alias.",
    handler: async ({ idOrSlug }) => {
      const team = await requireByIdOrSlug(teamService, idOrSlug, "Team");

      return { aliases: team.aliases.map(mapTeamAlias), name: team.name, teamId: team.id };
    },
    input: { idOrSlug: idOrSlugField("Team") },
    name: "list_team_aliases",
  }),

  defineTool({
    description:
      "List tournaments on sarpbc.org. Use activeOnly to focus on open events with pick'ems still available.",
    handler: async ({ activeOnly, limit }) => {
      const tournaments = await competition.tournaments({
        activeOnly: activeOnly ?? false,
        limit: limit ?? DEFAULT_PAGE_SIZE,
      });

      return tournaments.map(mapTournamentListItem);
    },
    input: {
      activeOnly: z
        .boolean()
        .optional()
        .describe("When true, return only active tournaments (no winner, not ended)."),
      limit: listLimit("tournaments"),
    },
    name: "get_tournaments",
  }),

  defineTool({
    description:
      "Get full tournament detail, including matches (each with forfeitedBy: the participant id of the side that forfeited or was disqualified, or null for a played match), the public URL, and format (1v1, 2v2 or 3v3) and registered participants (participant id, display name, team id, slug and name or null for a participant without a team, and players). start.gg tournaments are not returned.",
    handler: async ({ id }) => mapTournamentDetail(await competition.tournament(id)),
    input: { id: stageIdField },
    name: "get_tournament",
  }),

  defineTool({
    description:
      "Get a tournament stage prize distribution: placement, amount and ISO 4217 currency per team, with the players it lists and the sourceUrl the row was entered from (null when unknown). prizepool is the overall prize pool synced from PandaScore. Amounts are never converted between currencies.",
    handler: async ({ id }) => {
      const distribution = await competition.prizeDistribution(id);

      return { prizepool: distribution.prizepool, prizes: distribution.prizes, tournamentId: id };
    },
    input: { id: stageIdField },
    name: "get_tournament_prizes",
  }),

  defineTool({
    description:
      "Get per-player stats aggregated over a tournament stage (tournamentId) or a whole event (event), from the Ballchasing games imported for it. Each row is a sarpbc.org player with the team they played for (a stand-in counts for the side they played on): games, totals and per-game averages of goals, assists, saves, shots and demolitions, shootingPercentage (goals per shot) and goalParticipation (goals and assists per goal of their side), both percentages or null, and rating (goals added per 5 minutes over an average player, scaled so 1 is average; null until their Ballchasing stats are stored). Game accounts not linked to a player are only counted in unlinkedAccounts; link them with link_game_player. games is 0 when no stats were imported. start.gg tournaments are not returned, and an event only counts its other stages.",
    handler: async ({ tournamentId, event }) => {
      if (tournamentId !== undefined && event === undefined) {
        return await competition.tournamentPlayerStats(tournamentId);
      }

      if (event !== undefined && tournamentId === undefined) {
        return await competition.eventPlayerStats(event);
      }

      throw new InvalidInputError("Pass either tournamentId or event.");
    },
    input: {
      event: z.string().min(1).optional().describe("Event UUID or slug."),
      tournamentId: stageIdField.optional(),
    },
    name: "get_tournament_player_stats",
  }),

  defineTool({
    description:
      "Get the player awards already recorded for one tournament stage: award id, type, player, team and the sourceUrl it was recorded from (null when unknown). A stage has at most one award of each type. Read it before propose_player_award.",
    handler: async ({ id }) => {
      const awards = await competition.tournamentAwards(id);

      return {
        awards: awards.map(({ id: awardId, awardType, player, participant, sourceUrl }) => ({
          awardType,
          id: awardId,
          player,
          sourceUrl,
          team: participant.team,
        })),
        tournamentId: id,
      };
    },
    input: { id: stageIdField },
    name: "get_tournament_awards",
  }),

  defineTool({
    description:
      "Get the lineups entered for one match (series): per participant id, the players who actually played, in order. standIn is true for a player who is not on that participant's tournament roster. A match without entered lineups returns an empty list. start.gg matches are not returned. Read it before set_match_lineups.",
    handler: async ({ matchId }) => {
      const lineups = await competition.matchLineups(matchId);

      return {
        lineups: lineups.map(({ participantId, players }) => ({
          participantId,
          players: players.map(({ id, name, slug, standIn }) => ({ id, name, slug, standIn })),
        })),
        matchId,
      };
    },
    input: { matchId: matchIdField },
    name: "get_match_lineups",
  }),

  defineTool({
    description: `Get a player's competitive history: tournaments, trophies, stage awards and matches. ${HISTORY_NOTE}`,
    handler: async ({ idOrSlug, matchLimit }) => {
      const player = await requireByIdOrSlug(playerService, idOrSlug, "Player");
      const found = await competition.playerHistory(player.id);

      return {
        ...history(found, matchLimit ?? DEFAULT_PAGE_SIZE),
        awards: found.awards,
        player: mapPlayerSummary(player),
      };
    },
    input: { idOrSlug: idOrSlugField("Player", "zen-rl"), matchLimit: listLimit("matches") },
    name: "get_player_history",
  }),

  defineTool({
    description: `Get a team's competitive history: tournaments, trophies and matches. ${HISTORY_NOTE}`,
    handler: async ({ idOrSlug, matchLimit }) => {
      const team = await requireByIdOrSlug(teamService, idOrSlug, "Team");

      return {
        ...history(await competition.teamHistory(team.id), matchLimit ?? DEFAULT_PAGE_SIZE),
        team: mapTeamSummary(team),
      };
    },
    input: { idOrSlug: idOrSlugField("Team"), matchLimit: listLimit("matches") },
    name: "get_team_history",
  }),

  defineTool({
    description:
      "Get one match (series) in full: sides, score, status, bracket links, sources and streams, the lineups entered, and the per-game stats imported from Ballchasing (score and each player's goals, assists, saves, shots and demolitions per game). start.gg matches are not returned.",
    handler: async ({ ref }) => {
      const { match, games } = await competition.match(ref);

      return {
        games,
        lineups: await competition.matchLineups(match.id),
        match: mapMatchListResponse(match),
      };
    },
    input: {
      ref: z
        .string()
        .min(1)
        .describe("Match UUID, or the public number at the start of its URL (e.g. 4821)."),
    },
    name: "get_match",
  }),

  defineTool({
    description:
      "List roster moves, newest first, as on the public /transfers page: arrivals, departures and moves with dates, roles, teams and sources. Filter by team, player, type, role or dates.",
    handler: async ({ team, player, from, to, limit, offset, ...filter }) => {
      const [teamFilter, playerFilter] = await Promise.all([
        team === undefined ? undefined : requireByIdOrSlug(teamService, team, "Team"),
        player === undefined ? undefined : requireByIdOrSlug(playerService, player, "Player"),
      ]);

      const [transfers, count] = await transferService.findAndCount({
        ...filter,
        from: from === undefined ? undefined : new Date(from),
        limit: limit ?? DEFAULT_PAGE_SIZE,
        offset: offset ?? 0,
        playerId: playerFilter?.id,
        teamId: teamFilter?.id,
        to: to === undefined ? undefined : new Date(to),
      });

      return { count, transfers: transfers.map(mapTransfer) };
    },
    input: {
      from: z.iso.date().optional().describe("First day to include (YYYY-MM-DD)."),
      limit: listLimit("transfers"),
      offset: z.number().int().min(0).optional().describe("Transfers to skip (default 0)."),
      player: idOrSlugField("Player", "zen-rl").optional(),
      roles: z.array(z.enum(CONTRACT_ROLES)).min(1).optional().describe("Contract roles to keep."),
      team: idOrSlugField("Team").optional(),
      to: z.iso.date().optional().describe("Last day to include (YYYY-MM-DD)."),
      type: z.enum(TRANSFER_TYPES).optional().describe("Kind of move to keep."),
    },
    name: "list_transfers",
  }),

  defineTool({
    description:
      "Get a team prize earnings by year, with totals per currency (amounts are never converted).",
    handler: async ({ idOrSlug }) => {
      const team = await requireByIdOrSlug(teamService, idOrSlug, "Team");

      return await competition.teamEarnings(team.id);
    },
    input: { idOrSlug: idOrSlugField("Team") },
    name: "get_team_earnings",
  }),

  defineTool({
    description:
      "Get a player prize earnings by year, with totals per currency (amounts are never converted). A prize that lists players is split equally between them.",
    handler: async ({ idOrSlug }) => {
      const player = await requireByIdOrSlug(playerService, idOrSlug, "Player");

      return await competition.playerEarnings(player.id);
    },
    input: { idOrSlug: idOrSlugField("Player", "zen-rl") },
    name: "get_player_earnings",
  }),

  defineTool({
    description:
      "List matches across tournaments, mirroring the public /matches page: live matches, upcoming matches, or recently finished results. forfeitedBy is the participant id of the side that forfeited or was disqualified, or null for a played match.",
    handler: async ({ status, limit }) => {
      const [matches, total] = await competition.matches(status, limit ?? DEFAULT_PAGE_SIZE);

      return { matches: matches.map(mapMatchListResponse), total };
    },
    input: {
      limit: listLimit("matches"),
      status: z
        .enum(["live", "upcoming", "results"])
        .describe("live, upcoming, or results for recently finished matches."),
    },
    name: "get_matches",
  }),

  defineTool({
    description:
      "List news articles including drafts. Returns titles and slugs without full body — use get_news_article before editing.",
    handler: async ({ page, limit }) => {
      const result = await newsService.findAll(page ?? 0, limit ?? DEFAULT_PAGE_SIZE, {});

      return {
        data: result.data.map(mapNewsListItem),
        limit: result.limit,
        page: result.page,
        total: result.total,
      };
    },
    input: {
      limit: listLimit("articles per page"),
      page: z.number().int().min(0).optional().describe("0-based page index (default 0)."),
    },
    name: "list_news_articles",
    permission: "news.manage",
  }),

  defineTool({
    description:
      "Get a news article by slug or UUID, including unpublished drafts and both English and French fields. Use this before update_news_article.",
    handler: async ({ idOrSlug }) =>
      mapNewsAdminArticle(await newsService.findOneAdminByIdOrSlug(idOrSlug)),
    input: { idOrSlug: idOrSlugField("Article", "zen-joins-karmine-corp") },
    name: "get_news_article",
    permission: "news.manage",
  }),
];
