import { z } from "zod";
import { MAX_VODS_PER_GAME } from "@sarpbc/utils";
import type { NewsService } from "../../../news/application/news.service";
import { createNewsArticleFields } from "../../../news/infrastructure/http/dto/create-news-article.dto";
import { updateNewsArticleFields } from "../../../news/infrastructure/http/dto/update-news-article.dto";
import type { PlayerService } from "../../../roster/application/player.service";
import type { TeamService } from "../../../roster/application/team.service";
import type { ManualTournamentService } from "../../../tournament/application/manual-tournament.service";
import type { MatchService } from "../../../tournament/application/match/match.service";
import type { TournamentQueries } from "../../../tournament/application/ports";
import type { SyncNewTournamentsUseCase } from "../../../tournament/application/sync/sync-new-tournaments.use-case";
import type { SyncPandascoreTournamentUseCase } from "../../../tournament/application/sync/sync-pandascore-tournament.use-case";
import { matchPublicSlug } from "../../../tournament/domain/match";
import {
  createTournamentFields,
  updateTournamentFields,
} from "../../../tournament/infrastructure/http/dto/create-tournament.dto";
import { defineTool } from "../define-tool";
import { mapListedParticipants, mapMatchListResponse } from "../mappers";
import { tournamentNotFound } from "../redistributable-competition";
import { adminNewsEditUrl, matchUrl, tournamentUrl } from "../urls";
import { BODY_TAGS } from "./news-syntax";
import { resolveMatchParticipantIds } from "./resolve-match-participants";
import { dataSourceUrlField, describeFields, matchIdField } from "./tool-input";
import { toPatchedDate } from "../../../common/infrastructure/http/dto/iso-date.schema";
import {
  bracketLinksSchema,
  emptyBracketTeamsSchema,
} from "../../../tournament/infrastructure/http/dto/create-match.dto";
import { isRedistributable } from "../../../common/domain/data-source";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { requireUpdateFields } from "./update-fields";

const bestOf = z.number().int().min(1).max(9);

const matchSourceUrlInput = dataSourceUrlField(
  "Public page the match, its schedule or its score was taken from: the organiser's announcement, the official Rocket League rules or the start.gg or PandaScore page. Never Liquipedia, a mirror of it or BLAST.tv.",
);

const matchResultSchema = z.object({
  participantId: z.string().nullable(),
  score: z.number(),
});

const previousMatchesInput = bracketLinksSchema.describe(
  "Bracket feeders of this manual match: up to two { previousMatchId, type, slot } entries, where previousMatchId is a match UUID of the same stage, type says whether its winner or loser plays here and slot is the side it feeds (0 first, 1 second; when omitted, the first side with neither a participant nor another link). One link per side. The stage must have hasBracket enabled. Links must not form a cycle; the winner of a match feeds a single match, and so does its loser, so a double elimination upper match can send its winner and its loser to two different matches.",
);

const sidesInput = z
  .array(z.string().min(1).nullable())
  .max(2)
  .describe(
    "Tournament participant UUIDs from get_tournament, in side order (first side, then second side); null keeps a side empty, for example [null, id] when only the second side is known.",
  );

const NEWS_TYPE_MEANING =
  "short = follow the scene (results, rosters, announcements). article = understand the scene (analysis, context, stories).";

export interface WriteToolServices {
  newsService: Pick<NewsService, "create" | "update" | "findOneAdminByIdOrSlug">;
  tournaments: Pick<TournamentQueries, "findById">;
  teamService: Pick<TeamService, "findById" | "findBySlug">;
  playerService: Pick<PlayerService, "findById" | "findBySlug">;
  matchService: Pick<
    MatchService,
    | "createMatch"
    | "createEmptyBracket"
    | "setMatchWinner"
    | "setGameVods"
    | "updateMatch"
    | "setForfeit"
  >;
  manualTournamentService: Pick<ManualTournamentService, "create" | "update" | "setWinner">;
  pandascoreTournamentSync: Pick<
    SyncPandascoreTournamentUseCase,
    "execute" | "executeByPandascoreId"
  >;
  pandascoreNewTournamentsSync: Pick<SyncNewTournamentsUseCase, "execute">;
}

export const writeTools = ({
  newsService,
  tournaments,
  teamService,
  playerService,
  matchService,
  manualTournamentService,
  pandascoreTournamentSync,
  pandascoreNewTournamentsSync,
}: WriteToolServices) => [
  defineTool({
    description: `Create a news article draft. Write the English title and body. Optionally add French title and body so /fr readers see French. When mentioning a player or team, you MUST use the custom MDC components and resolve slugs with search_players / search_teams first; do not use plain names when a slug exists. When the primary source is an X/Twitter post, put the tweet tag on its own line in both English and French bodies (same URL). ${BODY_TAGS} A human must review and publish it in the admin app.`,
    handler: async (input, user) => {
      const article = await newsService.create(input, user.id);

      return {
        entityId: article.id,
        result: {
          adminEditUrl: adminNewsEditUrl(article.slug),
          id: article.id,
          isDraft: article.isDraft,
          note: "Draft created. A staff member must review and publish it in the admin app.",
          slug: article.slug,
          title: article.title,
          type: article.type,
        },
      };
    },
    input: describeFields(createNewsArticleFields, {
      content: "English article body in markdown.",
      contentFr:
        "Optional French body in markdown. Use the same player/team/tweet/match tags as English.",
      imageUrl: "Optional cover image URL.",
      slug: "Optional URL slug. Generated from the English title when omitted.",
      title: "English article headline.",
      titleFr: "Optional French headline.",
      type: `${NEWS_TYPE_MEANING} Defaults to short.`,
    }),
    name: "create_news_draft",
    permission: "news.manage",
    write: true,
  }),

  defineTool({
    description: `Update an existing news article. Pass only the fields to change. Pass null for titleFr, contentFr, or imageUrl to clear them. Does not publish: a human must review and publish in the admin app. When mentioning a player or team, you MUST use the custom MDC components. ${BODY_TAGS}`,
    handler: async ({ idOrSlug, ...fields }) => {
      requireUpdateFields(fields);

      const current = await newsService.findOneAdminByIdOrSlug(idOrSlug);
      const article = await newsService.update(current.slug, fields);

      return {
        entityId: article.id,
        result: {
          adminEditUrl: adminNewsEditUrl(article.slug),
          hasFrench: article.hasFrench,
          id: article.id,
          isDraft: article.isDraft,
          note: "Article updated. Publishing remains a human action in the admin app.",
          slug: article.slug,
          title: article.title,
          type: article.type,
        },
      };
    },
    input: {
      idOrSlug: z.string().min(1).describe("Current article slug or UUID."),
      ...describeFields(updateNewsArticleFields, {
        content: "Updated English body in markdown.",
        contentFr:
          "Updated French body in markdown, or null to clear. Keep the same tweet and match tags.",
        imageUrl: "Updated cover image URL, or null to clear.",
        slug: "New URL slug. Leave omitted to keep the current slug.",
        title: "Updated English headline.",
        titleFr: "Updated French headline, or null to clear.",
        type: NEWS_TYPE_MEANING,
      }),
    },
    name: "update_news_article",
    permission: "news.manage",
    write: true,
  }),

  defineTool({
    description:
      "Create a tournament match. A match has two sides; each side is a participant, the winner or loser of an earlier match of the stage (previousMatches, on a bracket stage), or empty, so a bracket can be drawn before its teams are known. Pass participantIds (tournament participant UUIDs from get_tournament, in side order, null for an empty side), teams (team UUIDs or slugs from search_teams or get_tournament) and/or players (player UUIDs or slugs, for 1v1 and 2v2 participants without a team); teams and players take the sides after participantIds. Every team or player must already be registered in the tournament. Zero, one or two sides may be filled; a match without two participants is created not_started and takes no status past not_started, scores, winner, forfeit, lineups or replays until both are known. Fill a side later with update_match participantIds once the feeding match is played. numberOfGames may be omitted or null when the best-of is unknown. results still use participant UUIDs. The response lists participants for manual and PandaScore tournaments. start.gg tournaments are not returned by get_tournament.",
    handler: async ({
      tournamentId,
      name,
      beginAt,
      endAt,
      status,
      numberOfGames,
      participantIds,
      teams,
      players,
      results,
      previousMatches,
      sourceUrl,
    }) => {
      const tournament = await tournaments.findById(tournamentId);

      if (!tournament) {
        throw tournamentNotFound(tournamentId);
      }

      const participants = await resolveMatchParticipantIds(
        tournament,
        { participantIds, players, teams },
        { players: playerService, teams: teamService },
      );

      const match = await matchService.createMatch(tournamentId, {
        beginAt: beginAt !== undefined && beginAt !== "" ? new Date(beginAt) : undefined,
        endAt: endAt !== undefined && endAt !== "" ? new Date(endAt) : undefined,
        name,
        numberOfGames: numberOfGames ?? undefined,
        participantIds: participants.map((participant) => participant?.id ?? null),
        previousMatches,
        results,
        sourceUrl,
        status,
      });

      return {
        entityId: match.id,
        result: {
          id: match.id,
          name: match.name,
          tournamentId,
          ...mapListedParticipants(
            tournament.source,
            participants.filter((participant) => participant !== null),
          ),
          url: matchUrl(match.publicId, matchPublicSlug(match)),
        },
      };
    },
    input: {
      beginAt: z.string().optional().describe("Scheduled start time (ISO 8601 date string)."),
      endAt: z.string().optional().describe("Scheduled or actual end time (ISO 8601)."),
      name: z
        .string()
        .min(1)
        .describe("Match display name carrying its round (e.g. Semi-final 1, Grand Final)."),
      numberOfGames: bestOf
        .nullable()
        .optional()
        .describe("Best-of series length, or null when unknown."),
      participantIds: sidesInput.optional(),
      players: z
        .array(z.string().min(1))
        .optional()
        .describe(
          "Player UUIDs or slugs of 1v1 or 2v2 participants without a team. Each one is resolved to the participant it plays in; one player of a duo is enough. Optional when participantIds or teams is set.",
        ),
      previousMatches: previousMatchesInput.optional(),
      results: z
        .array(matchResultSchema)
        .optional()
        .describe(
          "Per-participant scores, keyed by tournament participant UUID from get_tournament. Sets the winner when status is finished.",
        ),
      sourceUrl: matchSourceUrlInput.optional(),
      status: z.string().optional().describe("Match status (e.g. not_started, running, finished)."),
      teams: z
        .array(z.string().min(1))
        .optional()
        .describe(
          "Team UUIDs or slugs. Each one must already be registered in the tournament and is resolved to its participant id. Optional when participantIds or players is set.",
        ),
      tournamentId: z.string().min(1).describe("Tournament UUID the match belongs to."),
    },
    name: "create_match",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Set the winner of a finished match by tournament participant id from get_tournament.",
    handler: async ({ matchId, winnerId }) => {
      const match = await matchService.setMatchWinner(matchId, winnerId);

      return {
        entityId: match.id,
        result: {
          id: match.id,
          url: matchUrl(match.publicId, matchPublicSlug(match)),
          winnerId,
        },
      };
    },
    input: {
      matchId: matchIdField,
      winnerId: z.string().min(1).describe("Tournament participant UUID of the winning team."),
    },
    name: "set_match_winner",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Replace the VOD links of one game of a match (any source, PandaScore included). Links are https twitch.tv, youtube.com or youtu.be URLs, optionally timestamped with t= (seconds or 1h2m3s); the source is derived from the host. Pass an empty list to clear the game. Returns every VOD link of the match.",
    handler: async ({ matchId, game, links }) => {
      const match = await matchService.setGameVods(matchId, game, links);

      return {
        entityId: match.id,
        result: {
          id: match.id,
          url: matchUrl(match.publicId, matchPublicSlug(match)),
          vods: match.vods,
        },
      };
    },
    input: {
      game: z.number().int().min(1).describe("Game number in the series, starting at 1."),
      links: z
        .array(
          z.object({
            language: z
              .string()
              .min(2)
              .max(2)
              .describe("ISO 639-1 language of the broadcast (e.g. en, fr, de, es)."),
            source: z
              .enum(["twitch", "youtube"])
              .optional()
              .describe("Must match the URL host when given."),
            url: z.string().min(1).max(2048).describe("https VOD URL, optionally with t=."),
          }),
        )
        .max(MAX_VODS_PER_GAME)
        .describe("VOD links for this game; replaces the existing ones."),
      matchId: matchIdField,
    },
    name: "set_match_game_vods",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Correct the name, best-of length, score, status, dates, participants or bracket links of a match. On a PandaScore match (pandascoreId set) a correction needs a sourceUrl (or a source already recorded on the match) and wins over the sync: later syncs keep each corrected value, sides and bracket links included. sourceUrl alone is recorded as the match source. Scores replace all existing scores; on a finished match they also set the winner. A status other than finished clears the winner. participantIds replaces the participants of both sides in side order (null for an empty side, an empty list empties the match), for example to put the winner of a played feeder on the side its link feeds; changing the sides of a scored match needs its new results in the same call. previousMatches replaces every bracket link of the match, each on its slot; pass an empty list to clear them. A match without two participants stays not_started, without scores, winner or forfeit. On a forfeited match (forfeitedBy set), scores that make the forfeiting side the winner, sides that leave it out or a status other than finished clear the forfeit.",
    handler: async ({ matchId, beginAt, endAt, ...fields }) => {
      requireUpdateFields({ beginAt, endAt, ...fields });

      const match = await matchService.updateMatch(matchId, {
        ...fields,
        beginAt: toPatchedDate(beginAt),
        endAt: toPatchedDate(endAt),
      });

      return { entityId: match.id, result: mapMatchListResponse(match) };
    },
    input: {
      beginAt: z.iso
        .datetime({ offset: true })
        .nullable()
        .optional()
        .describe("Start time (ISO 8601), or null."),
      endAt: z.iso
        .datetime({ offset: true })
        .nullable()
        .optional()
        .describe("End time (ISO 8601), or null."),
      matchId: matchIdField,
      name: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Match display name carrying its round (e.g. Semi-final 1, Grand Final)."),
      numberOfGames: bestOf
        .nullable()
        .optional()
        .describe("Best-of series length, or null when unknown."),
      participantIds: sidesInput.optional(),
      previousMatches: previousMatchesInput.optional(),
      results: z
        .array(z.object({ participantId: z.string().min(1), score: z.number().int().min(0) }))
        .min(2)
        .optional()
        .describe(
          "Score of every match participant, keyed by tournament participant UUID from get_tournament.",
        ),
      sourceUrl: matchSourceUrlInput.nullable().optional(),
      status: z.enum(["not_started", "running", "finished"]).optional().describe("Match status."),
    },
    name: "update_match",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Mark one side of a two-sided match as having forfeited or been disqualified, or clear the forfeit. Works on any match, PandaScore included. When the cited source (for example a start.gg set shown as DQ with a -1 score) reports a forfeit or disqualification, record it here instead of entering the score. A forfeit keeps the series counted normally for standings and pick'em: the winner becomes the other side and the score becomes the series default (3-0 in a best of 5; the score is kept when the series length is unknown). Passing participantId null clears the forfeit without touching the score or the winner. sourceUrl is required to declare a forfeit and optional to clear one; when given it is recorded as the match source like set_source.",
    handler: async ({ matchId, participantId, sourceUrl }) => {
      if (participantId !== null && sourceUrl === undefined) {
        throw new InvalidInputError(
          "Give the sourceUrl that shows the forfeit or disqualification.",
        );
      }

      const match = await matchService.setForfeit(matchId, participantId, sourceUrl);

      return { entityId: match.id, result: mapMatchListResponse(match), sourceUrl };
    },
    input: {
      matchId: matchIdField,
      participantId: z
        .string()
        .min(1)
        .nullable()
        .describe(
          "Tournament participant UUID (from get_tournament) of the side that forfeited or was disqualified, or null to clear the forfeit.",
        ),
      sourceUrl: matchSourceUrlInput.optional(),
    },
    name: "set_match_forfeit",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Generate an empty single-elimination bracket on a manual stage that has hasBracket enabled and no match yet: 4 teams gives two semifinals and a grand final (3 matches), 8 teams four quarterfinals, two semifinals and a grand final (7 matches), 16 teams 15 matches. Matches are created not started, without teams or dates, each winner linked to the next round. Fill each match later with update_match participantIds and beginAt. To undo, delete the matches from the final backwards.",
    handler: async ({ tournamentId, teams, numberOfGames }) => {
      const tournament = await tournaments.findById(tournamentId);

      if (!tournament) {
        throw tournamentNotFound(tournamentId);
      }

      const matches = await matchService.createEmptyBracket(tournamentId, {
        numberOfGames,
        teams,
      });

      const result = {
        created: matches.length,
        tournamentId,
        url: tournamentUrl(tournament),
      };

      return {
        entityId: tournamentId,
        result: isRedistributable(tournament.source)
          ? { ...result, matches: matches.map(mapMatchListResponse) }
          : result,
      };
    },
    input: {
      numberOfGames: bestOf.optional().describe("Best-of length given to every generated match."),
      teams: emptyBracketTeamsSchema.describe("Number of teams in the bracket: 4, 8 or 16."),
      tournamentId: z.string().min(1).describe("Manual stage UUID."),
    },
    name: "create_empty_bracket",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Create a manual tournament on sarpbc.org. PandaScore-synced tournaments cannot be created through this tool. Pass eventId to add it as a stage (phase) of an existing event from list_events or create_event; otherwise it gets an event of its own named after it. The response includes participants (participant id plus team id, slug and name) unless source is startgg.",
    handler: async (input) => {
      const tournament = await manualTournamentService.create(input);

      return {
        entityId: tournament.id,
        result: {
          event: tournament.event,
          id: tournament.id,
          name: tournament.name,
          slug: tournament.slug,
          source: tournament.source,
          ...mapListedParticipants(tournament.source, tournament.participants),
          url: tournamentUrl(tournament),
        },
      };
    },
    input: describeFields(createTournamentFields, {
      beginAt: "Start date (YYYY-MM-DD).",
      endAt: "End date (YYYY-MM-DD).",
      eventId: "Event UUID to add this tournament to as a stage. Omit to create its own event.",
      format:
        "Team size: 1v1, 2v2 or 3v3 (default). A 1v1 tournament has player participants only, a 3v3 tournament team participants only, a 2v2 tournament either.",
      hasBracket:
        "Show this stage as a bracket tree once its matches are linked (previousMatches on create_match or update_match), or generate one with create_empty_bracket.",
      imageUrl: "Optional cover image URL.",
      leagueId: "Optional league UUID from list_leagues.",
      name: "Tournament display name; the stage name when eventId is set (e.g. Finals).",
      playerParticipants:
        "Participants without a team, for 1v1 and 2v2: each entry lists the player UUIDs of one participant (one player in 1v1, two in 2v2). Use search_players to find ids. Never create a team for a single player. The response lists each participant id.",
      slug: "Optional URL slug of the new event. Generated from the name when omitted. Not allowed with eventId.",
      source:
        "startgg when the data comes from start.gg; MCP reads then never return it. Defaults to manual.",
      teamIds:
        "Team UUIDs to register as participants. Use search_teams to find ids. Each participant gets a snapshot of its team's current active players as its roster; correct it with update_tournament rosters. Not allowed in 1v1. The response lists each participant id.",
      tier: "Optional competitive tier label (e.g. S-Tier).",
    }),
    name: "create_tournament",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Update a tournament. Every listed field works on manual and PandaScore tournaments. On a PandaScore tournament a correction needs a sourceUrl (or a source already recorded on the stage) and wins over the sync: later syncs keep each corrected value, including its event, format, participants, bracket flag and corrected rosters; pass endAt null to hand the end date back to the sync. eventId moves a tournament to another event as one of its stages; the event it leaves stays stored but drops off the site once it has no stage. A manual tournament that has an event of its own keeps that event's name, slug and league in step with its own; rename or re-slug a shared event with update_event. The response includes participants for manual and PandaScore tournaments.",
    handler: async ({ tournamentId, ...input }) => {
      const tournament = await manualTournamentService.update(tournamentId, input);

      return {
        entityId: tournament.id,
        result: {
          endAt: tournament.endAt,
          event: tournament.event,
          id: tournament.id,
          imageUrl: tournament.imageUrl,
          name: tournament.name,
          slug: tournament.slug,
          source: tournament.source,
          sourceUrl: tournament.sourceUrl,
          staffFields: tournament.staffFields,
          ...mapListedParticipants(tournament.source, tournament.participants),
          url: tournamentUrl(tournament),
        },
      };
    },
    input: {
      tournamentId: z.string().min(1).describe("Tournament UUID to update."),
      ...describeFields(updateTournamentFields, {
        beginAt: "Start date (YYYY-MM-DD), or null.",
        endAt: "End date (YYYY-MM-DD), or null.",
        eventId: "Event UUID to move this tournament to, from list_events or get_event.",
        format:
          "Team size: 1v1, 2v2 or 3v3. The current participants (or the teamIds and playerParticipants sent with it) must fit the new format.",
        hasBracket:
          "true shows the stage as a bracket tree once its matches are linked; false is refused while any of its matches still has bracket links.",
        imageUrl: "Cover image URL, or null.",
        leagueId: "League UUID, or null to clear the league.",
        name: "Tournament display name.",
        playerParticipants:
          "Replace the participants without a team (1v1 players, 2v2 duos) with this list; each entry lists the player UUIDs of one participant. Team participants are kept. The response lists each participant id.",
        rosters:
          "Replace the tournament roster of the listed participants (teamId of an existing participant, playerIds who played this tournament for the team, and optionally sourceUrl: the public page the roster comes from, null to clear it, never Liquipedia or BLAST.tv; omitted keeps the current source); other participants keep theirs. On a PandaScore tournament a roster without its own sourceUrl takes the correction source. Applied after teamIds.",
        slug: "URL slug of the event this tournament has of its own. Not allowed with eventId.",
        sourceUrl:
          "Public page the corrected values come from: the official rules, the organiser's announcement or a VOD; never Liquipedia, a mirror of it or BLAST.tv. Recorded as the stage source; null clears it.",
        teamIds:
          "Replace participating teams with this list of team UUIDs. A newly added team gets a snapshot of its current active players as its tournament roster. Participants without a team are kept. The response lists each participant id.",
        tier: "Competitive tier label, or null to clear.",
      }),
    },
    name: "update_tournament",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Set or clear the winner of a tournament stage. Pass the tournament participant UUID from get_tournament, or null to clear the winner. The participant must belong to the stage. Team and player trophies are read from this winner. On a manual stage the winner is kept if the stage is later linked to PandaScore. On a PandaScore stage, changing the winner needs a sourceUrl (or a source already recorded on the stage) and later syncs keep it; null hands the winner back to the sync. start.gg stages are not returned by get_tournament.",
    handler: async ({ tournamentId, participantId, sourceUrl }) => {
      const tournament = await manualTournamentService.setWinner(
        tournamentId,
        participantId,
        sourceUrl,
      );

      return {
        entityId: tournament.id,
        result: {
          id: tournament.id,
          name: tournament.name,
          source: tournament.source,
          staffFields: tournament.staffFields,
          url: tournamentUrl(tournament),
          winnerId: tournament.winner?.id ?? null,
        },
      };
    },
    input: {
      participantId: z
        .uuid()
        .nullable()
        .describe("Tournament participant UUID of the winner, or null to clear it."),
      sourceUrl: dataSourceUrlField(
        "Public page the winner was taken from: the organiser's announcement, the official rules or a VOD. Required when changing the winner of a PandaScore stage. Never Liquipedia, a mirror of it or BLAST.tv.",
      ).optional(),
      tournamentId: z.string().min(1).describe("Tournament stage UUID."),
    },
    name: "set_tournament_winner",
    permission: "tournaments.manage",
    write: true,
  }),

  defineTool({
    description:
      "Run a PandaScore sync. The sync links a PandaScore tournament to the manual stage it clearly is (same league, close name, overlapping dates, mostly the same teams) and proposes a link_pandascore for staff review when unsure; list_roster_proposals shows those. With pandascoreId and tournamentId, link that manual tournament to its PandaScore tournament: the manual tournament becomes the synced stage (keeping its id, URLs, image, event, match names, sides and bracket links), each PandaScore match claims the manual match with the same two teams in the same round and updates its times and scores, and PandaScore matches without one are created. If that PandaScore tournament was already imported as another stage, that duplicate is merged in: its games, stats, lineups, streams, VODs, comments and picks move to the matching manual matches, its other matches move into the manual stage, then the duplicate and its event, when left empty, are deleted, freeing the event slug; nothing is excluded from the sync. The result reports the matches claimed and created and what the merge moved. With pandascoreId only, import or refresh that PandaScore tournament (e.g. 21623 for EWC 2026 Group A), for one that exists on PandaScore but is missing from sarpbc. With tournamentId only, refresh that synced tournament. With neither, discover missing tournaments (reconcile past, upcoming and running) then apply PandaScore incidents (creations and updates).",
    handler: async ({ pandascoreId, tournamentId }) => {
      if (pandascoreId !== undefined) {
        const outcome = await pandascoreTournamentSync.executeByPandascoreId(
          pandascoreId,
          tournamentId,
        );

        if (outcome.kind === "proposed") {
          return {
            entityId: outcome.link.tournamentId,
            result: { proposedLink: outcome.link, scope: "proposed_link" },
          };
        }

        const { tournament, claimedMatches, createdMatches, merged } = outcome;

        return {
          entityId: tournament.id,
          result: {
            claimedMatches,
            createdMatches,
            id: tournament.id,
            merged,
            name: tournament.name,
            pandascoreId: tournament.pandascoreId,
            source: tournament.source,
            url: tournamentUrl(tournament),
          },
        };
      }

      if (tournamentId !== undefined) {
        await pandascoreTournamentSync.execute(tournamentId);

        return { entityId: tournamentId, result: { scope: "single", success: true, tournamentId } };
      }

      const sync = await pandascoreNewTournamentsSync.execute();

      return { result: { scope: "new_tournaments", success: true, sync } };
    },
    input: {
      pandascoreId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("PandaScore tournament id (from api.pandascore.co /tournaments/:id)."),
      tournamentId: z
        .uuid()
        .optional()
        .describe("Local tournament UUID: the manual one to link, or the synced one to refresh."),
    },
    name: "sync_pandascore",
    permission: "tournaments.manage",
    write: true,
  }),
];
