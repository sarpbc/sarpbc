import { z } from "zod";
import {
  CONTRACT_ROLES,
  PLAYER_AWARD_TYPES,
  PLAYER_STATUSES,
  ROSTER_PROPOSAL_STATUSES,
  SEASON_AWARD_TYPES,
  STREAM_KINDS,
  TEAM_LOGO_VARIANTS,
  VIEWERSHIP_SCOPES,
} from "@sarpbc/types";
import type { PlayerStatus, RosterChange, RosterProposalStatus, StreamInput } from "@sarpbc/types";
import {
  MAX_LINEUP_PLAYERS,
  MAX_CIRCUIT_PLACEMENT,
  MAX_CIRCUIT_POINTS,
  MAX_CIRCUIT_SCALE_TIERS,
  MAX_CIRCUIT_STAGE_TEAMS,
  MAX_STREAMS,
  ROSTER_PROPOSAL_PERMISSIONS,
  MAX_VIEWERS,
  SEASON_AWARD_PRESENTER_MAX_LENGTH,
  SEASON_AWARD_REGION_MAX_LENGTH,
  SEASON_AWARD_SOURCE_URL_MAX_LENGTH,
  STREAM_CHANNEL_MAX_LENGTH,
  TEAM_ALIAS_NAME_MAX_LENGTH,
  TEAM_ALIAS_URL_MAX_LENGTH,
  VIEWERSHIP_SOURCE_NAME_MAX_LENGTH,
  isForbiddenViewershipSource,
  isLiquipediaSourceHost,
} from "@sarpbc/utils";
import { isRedistributable, sourceFromUrl } from "../../../common/domain/data-source";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { MAX_TEAM_LOGO_BYTES, MIN_TEAM_LOGO_PIXELS } from "../../../roster/domain/team-logo";
import type {
  ProposedChange,
  RosterProposalService,
} from "../../../roster-proposal/application/roster-proposal.service";
import { defineTool } from "../define-tool";
import {
  proposalSourceUrlSchema as sourceUrlSchema,
  proposed,
  proposer,
  requireChangePermission,
} from "./proposals";
import { requireUpdateFields } from "./update-fields";

const DEFAULT_PLAYER_STATUS = "free_agent" satisfies PlayerStatus;
const DEFAULT_PROPOSAL_STATUS = "pending" satisfies RosterProposalStatus;

const withoutLiquipedia = (use: string) =>
  [
    (url: string) => !URL.canParse(url) || !isLiquipediaSourceHost(new URL(url).hostname),
    `Liquipedia is not an accepted source; ${use}`,
  ] as const;

const streamsSchema = z
  .array(
    z.object({
      channel: z
        .string()
        .max(STREAM_CHANNEL_MAX_LENGTH)
        .optional()
        .describe(
          "Channel name. Optional for twitch.tv, kick.com and youtube.com/@handle URLs, where it defaults to the channel in the URL.",
        ),
      kind: z
        .enum(STREAM_KINDS)
        .describe("official for the organiser's broadcast, costream for an authorised co-stream."),
      language: z
        .string()
        .min(2)
        .max(2)
        .describe("ISO 639-1 language of the broadcast (e.g. en, fr, de, es)."),
      url: z
        .string()
        .min(1)
        .max(2048)
        .describe(
          "https URL of the live channel (twitch.tv, youtube.com, kick.com or another site).",
        ),
    }),
  )
  .max(MAX_STREAMS)
  .describe(
    "The complete list of live streams; once approved it replaces the current list. An empty list clears it, so the inherited list shows again.",
  );

const circuitPlacement = z.number().int().min(1).max(MAX_CIRCUIT_PLACEMENT);

const circuitScaleSchema = z
  .array(
    z.object({
      from: circuitPlacement.describe("Best placement of the range (1 for the winner)."),
      points: z
        .number()
        .int()
        .min(0)
        .max(MAX_CIRCUIT_POINTS)
        .describe("Points awarded to every team finishing in this range."),
      to: circuitPlacement.describe("Worst placement of the range; equal to from for one place."),
    }),
  )
  .max(MAX_CIRCUIT_SCALE_TIERS)
  .describe(
    "The complete official scale of this stage, copied from the cited source; ranges must not overlap. Never estimate or invent points. An empty list keeps the stage in the circuit without awarding points.",
  );

const circuitSourceUrlSchema = sourceUrlSchema.describe(
  "Required public page of the official rules or announcement that publishes the scale. Never Liquipedia, a mirror of it or BLAST.tv.",
);

const circuitWorldwideSchema = z
  .boolean()
  .describe(
    "True when the stage is open to teams of every region, such as a Major or a world championship. In a regional circuit such a stage credits only the teams listed in regionTeamIds; in a worldwide circuit it credits every team. Omit or false for a stage of the circuit's own region, such as a regional Open.",
  );

const circuitRegionTeamsSchema = z
  .array(z.uuid())
  .max(MAX_CIRCUIT_STAGE_TEAMS)
  .describe(
    "UUIDs of the teams of the circuit's region that took part in this worldwide stage. Only they earn points from it in a regional circuit. Each team must have played a stage of the same event. Omitted means none.",
  );

const circuitFinishesSchema = z
  .array(
    z.object({
      placement: circuitPlacement.describe(
        "The team's official final placement in the whole event, e.g. 9 for a 9th-12th finish.",
      ),
      teamId: z.uuid().describe("UUID of a team that played a stage of the same event."),
    }),
  )
  .max(MAX_CIRCUIT_STAGE_TEAMS)
  .describe(
    "Official final placements in the event that this stage's own placements do not hold, such as the 9th-16th places decided in groups or pools before the playoffs. Each entry replaces the stage placement of its team and is scored with this stage's scale. Use the placement the official rules give (e.g. 9 for every team eliminated in the GSL lower semi-finals of a 16-team Open). Never estimate. Omitted means none.",
  );

const STREAMS_NOTE =
  "An event list is inherited by its tournaments that have no list of their own, and a tournament list by its matches that have none; a list set lower down replaces the inherited one entirely. PandaScore entities are accepted. start.gg tournaments and matches are refused. A start.gg sourceUrl marks the streams as start.gg data: the site shows them with credit and they stay out of the MCP.";

const streamsChange = (
  target: "event" | "tournament" | "match",
  id: string,
  streams: StreamInput[],
) => {
  switch (target) {
    case "event": {
      return { eventId: id, kind: "set_event_streams", streams } satisfies RosterChange;
    }

    case "tournament": {
      return { kind: "set_tournament_streams", streams, tournamentId: id } satisfies RosterChange;
    }

    case "match": {
      return { kind: "set_match_streams", matchId: id, streams } satisfies RosterChange;
    }

    default: {
      const unreachable: never = target;

      return unreachable;
    }
  }
};

const MERGE_KINDS = {
  player: "merge_players",
  team: "merge_teams",
} as const satisfies Record<string, RosterChange["kind"]>;

const viewershipSourceUrlSchema = sourceUrlSchema
  .regex(/^https:\/\//u, "Use an https URL")
  .refine(
    (url) => !URL.canParse(url) || !isForbiddenViewershipSource(new URL(url).hostname),
    "Liquipedia, BLAST.tv and start.gg are not accepted viewership sources",
  )
  .describe(
    "Required public https page that states the numbers, such as an Esports Charts page or a public viewer counter. It is shown on the site as the credit. Never Liquipedia, BLAST.tv or start.gg.",
  );

const viewershipInput = {
  averageViewers: z
    .number()
    .int()
    .min(0)
    .max(MAX_VIEWERS)
    .optional()
    .describe("Average concurrent viewers, when the source states it. At most peakViewers."),
  measuredAt: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("When the source measured the peak (ISO 8601 date-time), if it says so."),
  peakViewers: z.number().int().min(0).max(MAX_VIEWERS).describe("Peak concurrent viewers."),
  scope: z
    .enum(VIEWERSHIP_SCOPES)
    .describe(
      "official when the numbers cover the official broadcasts only, with_costreams when they include co-streams.",
    ),
  sourceName: z
    .string()
    .trim()
    .min(1)
    .max(VIEWERSHIP_SOURCE_NAME_MAX_LENGTH)
    .describe("Name of the source to credit next to the numbers (e.g. Esports Charts)."),
  sourceUrl: viewershipSourceUrlSchema,
};

const VIEWERSHIP_NOTE =
  "Once approved, it replaces the current numbers. Enter only numbers a public source states; no replay statistics. PandaScore entities are accepted. start.gg tournaments and matches are refused.";

const reasonSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .describe("Why the entity should be removed, for the staff reviewer.");

const contractDateSchema = z.iso.date("Use a real YYYY-MM-DD date");

const effectiveDateSchema = contractDateSchema.describe(
  "Date the move takes effect according to the source (YYYY-MM-DD).",
);

const aliasSourceUrlSchema = sourceUrlSchema.describe(
  "Required official source for the name and its dates: the team, one of its players, the organiser, RLEsports or PandaScore. Never Liquipedia, a mirror of it or BLAST.tv, not even as a lead.",
);

const teamAliasInput = {
  from: contractDateSchema.describe("First day the team used the name (YYYY-MM-DD)."),
  logoUrl: z
    .url()
    .max(TEAM_ALIAS_URL_MAX_LENGTH)
    .regex(/^https:\/\//u, "Use an https URL")
    .refine(...withoutLiquipedia("use the team's official asset"))
    .optional()
    .describe("Optional https URL of the official logo used with this name. Never Liquipedia."),
  name: z.string().trim().min(1).max(TEAM_ALIAS_NAME_MAX_LENGTH).describe("The former name."),
  pandascoreId: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      "Optional id of a separate PandaScore team record that carried this name, so PandaScore imports of it land on this team.",
    ),
  sourceUrl: aliasSourceUrlSchema,
  teamId: z.uuid().describe("UUID of the team that used the name."),
  to: contractDateSchema
    .optional()
    .describe(
      "Day the team stopped using the name, such as the rebrand date (YYYY-MM-DD). Omit while the name is still in use.",
    ),
};

const ALIAS_NOTE =
  "Use this for a rebrand or a sponsor name, never merge or create_team. Past tournaments and matches then show the name in force on their date, and search finds the team by it. Only record names and dates the source states.";

const contractRoleSchema = z
  .enum(CONTRACT_ROLES)
  .describe(
    "Contract role. Players: active, benched, or loaned. Staff: coach, assistant_coach, analyst, or manager. Defaults to active. When a player moves into a staff role, open a new contract with that role instead of changing their past player contracts.",
  );

const countrySchema = z
  .string()
  .regex(/^[A-Z]{2}$/u, "Use an ISO 3166-1 alpha-2 code")
  .describe("ISO 3166-1 alpha-2 country code (e.g. FR).");

const playerStatusSchema = z.enum(PLAYER_STATUSES).describe("Career status.");

const LOGO_LIMITS = `at most ${MAX_TEAM_LOGO_BYTES / (1024 * 1024)} MB, at least ${MIN_TEAM_LOGO_PIXELS}x${MIN_TEAM_LOGO_PIXELS} pixels`;

export interface RosterToolServices {
  rosterProposalService: Pick<RosterProposalService, "propose" | "proposeTeamLogo" | "list">;
}

const DELETABLE_ENTITIES = ["match", "team", "tournament", "event"] as const;

const deletionChange = (
  entity: (typeof DELETABLE_ENTITIES)[number],
  id: string,
  reason: string,
  mergeIntoTeamId: string | undefined,
) => {
  switch (entity) {
    case "match": {
      return { kind: "delete_match", matchId: id, reason } satisfies ProposedChange;
    }

    case "team": {
      return { kind: "delete_team", mergeIntoTeamId, reason, teamId: id } satisfies ProposedChange;
    }

    case "tournament": {
      return { kind: "delete_tournament", reason, tournamentId: id } satisfies ProposedChange;
    }

    case "event": {
      return { eventId: id, kind: "delete_event", reason } satisfies ProposedChange;
    }

    default: {
      const exhaustive: never = entity;

      throw new Error(`Unhandled entity: ${String(exhaustive)}`);
    }
  }
};

const PANDASCORE_SYNC_AUTHOR = "PandaScore sync";

const redistributableChange = (change: RosterChange, sourceUrl: string) => {
  if (
    change.kind === "set_event_streams" ||
    change.kind === "set_tournament_streams" ||
    change.kind === "set_match_streams"
  ) {
    return isRedistributable(sourceFromUrl(sourceUrl))
      ? change
      : ({ ...change, streams: [] } satisfies RosterChange);
  }

  return change satisfies RosterChange;
};

export const rosterTools = ({ rosterProposalService }: RosterToolServices) => {
  const propose = proposer(rosterProposalService);

  return [
    defineTool({
      description:
        "Propose adding a player or staff member to a team's current roster. Once approved, closes the player's open contracts at effectiveDate and opens a new one with the given role, so roster history is kept. Use the same team with a new role when a player changes role there, for example from active to benched or from player to coach; the same team and role is rejected. Check get_player and get_team first.",
      handler: async ({ sourceUrl, role, ...input }, user) =>
        await propose(
          { kind: "add_player_to_team", ...input, contractRole: role },
          sourceUrl,
          user.id,
        ),
      input: {
        effectiveDate: effectiveDateSchema,
        playerId: z.uuid().describe("Player UUID."),
        role: contractRoleSchema.optional(),
        sourceUrl: sourceUrlSchema,
        teamId: z.uuid().describe("Team UUID."),
      },
      name: "add_player_to_team",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose removing a player from a team's current roster. Once approved, closes the open contract at effectiveDate instead of deleting it, clears the player's current team and sets the player's status. Also detaches a player whose current team has no contract, such as one imported from PandaScore: pass that team.",
      handler: async ({ sourceUrl, status, ...input }, user) =>
        await propose(
          {
            kind: "remove_player_from_team",
            ...input,
            status: status ?? DEFAULT_PLAYER_STATUS,
          },
          sourceUrl,
          user.id,
        ),
      input: {
        effectiveDate: effectiveDateSchema,
        playerId: z.uuid().describe("Player UUID."),
        sourceUrl: sourceUrlSchema,
        status: z
          .enum(["free_agent", "retired"])
          .optional()
          .describe(`Status after leaving. Defaults to ${DEFAULT_PLAYER_STATUS}.`),
        teamId: z.uuid().describe("Team UUID the player leaves."),
      },
      name: "remove_player_from_team",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description: `Propose creating a player or staff member. Run search_players and list_roster_proposals first to avoid duplicates. Pass teamId and effectiveDate, and role for staff, to also open a contract with that team once approved, as add_player_to_team does; the player is then active. Without a team, the status defaults to ${DEFAULT_PLAYER_STATUS}.`,
      handler: async ({ name, country, status, sourceUrl, teamId, effectiveDate, role }, user) => {
        const player = { kind: "create_player", name, nationality: country } as const;

        if (teamId === undefined) {
          if (effectiveDate !== undefined || role !== undefined) {
            throw new InvalidInputError("effectiveDate and role require teamId");
          }

          return await propose(
            { ...player, status: status ?? DEFAULT_PLAYER_STATUS },
            sourceUrl,
            user.id,
          );
        }

        if (effectiveDate === undefined) {
          throw new InvalidInputError("teamId requires effectiveDate");
        }

        if (status !== undefined && status !== "active") {
          throw new InvalidInputError("A player who joins a team is active; omit status");
        }

        return await propose(
          { ...player, contractRole: role, effectiveDate, status: "active", teamId },
          sourceUrl,
          user.id,
        );
      },
      input: {
        country: countrySchema.optional(),
        effectiveDate: effectiveDateSchema
          .optional()
          .describe("Date the player joins teamId according to the source (YYYY-MM-DD)."),
        name: z.string().min(1).max(255).describe("In-game name."),
        role: contractRoleSchema.optional(),
        sourceUrl: sourceUrlSchema,
        status: playerStatusSchema.optional(),
        teamId: z.uuid().optional().describe("Optional UUID of the team the player joins."),
      },
      name: "create_player",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose updating a player's name, country, or status. Use add_player_to_team and remove_player_from_team to change teams or roles.",
      handler: async ({ playerId, name, country, status, sourceUrl }, user) => {
        requireUpdateFields({ country, name, status });

        return await propose(
          { kind: "update_player", name, nationality: country, playerId, status },
          sourceUrl,
          user.id,
        );
      },
      input: {
        country: countrySchema.optional(),
        name: z.string().min(1).max(255).optional().describe("In-game name."),
        playerId: z.uuid().describe("Player UUID."),
        sourceUrl: sourceUrlSchema,
        status: playerStatusSchema.optional(),
      },
      name: "update_player",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose creating a team. Run search_teams and list_roster_proposals first to avoid duplicates.",
      handler: async ({ name, country, imageUrl, sourceUrl }, user) =>
        await propose(
          { imageUrl, kind: "create_team", location: country, name },
          sourceUrl,
          user.id,
        ),
      input: {
        country: countrySchema.optional(),
        imageUrl: z.url().max(255).optional().describe("Logo URL."),
        name: z.string().min(1).max(255).describe("Team name."),
        sourceUrl: sourceUrlSchema,
      },
      name: "create_team",
      permission: "teams.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose updating a team's name, country, or logo URL, or marking it inactive. Prefer upload_team_logo for logos. Remove current players before setting active to false. Use propose_delete only for a team created by mistake.",
      handler: async ({ teamId, name, country, imageUrl, active, sourceUrl }, user) => {
        requireUpdateFields({ active, country, imageUrl, name });

        return await propose(
          { active, imageUrl, kind: "update_team", location: country, name, teamId },
          sourceUrl,
          user.id,
        );
      },
      input: {
        active: z.boolean().optional().describe("False marks a disbanded team inactive."),
        country: countrySchema.optional(),
        imageUrl: z.url().max(255).optional().describe("Logo URL."),
        name: z.string().min(1).max(255).optional().describe("Team name."),
        sourceUrl: sourceUrlSchema,
        teamId: z.uuid().describe("Team UUID."),
      },
      name: "update_team",
      permission: "teams.manage",
      write: true,
    }),

    defineTool({
      description: `Propose a team logo variant stored on sarpbc.org. Downloads imageUrl (https PNG, WebP or SVG, ${LOGO_LIMITS}), rejects unsafe SVGs, and stores a square transparent WebP. Use the light variant for light backgrounds and the dark variant for dark backgrounds. Once approved, it replaces that variant on the team; the review shows it on both backgrounds.`,
      handler: async ({ teamId, variant, imageUrl, sourceUrl }, user) =>
        proposed(
          await rosterProposalService.proposeTeamLogo(
            { imageUrl, teamId, variant },
            sourceUrl,
            user.id,
          ),
          sourceUrl,
        ),
      input: {
        imageUrl: z
          .url()
          .regex(/^https:\/\//u, "Use an https URL")
          .refine(...withoutLiquipedia("use the team's official asset"))
          .describe(
            "Direct https URL of the official logo file (PNG, WebP or SVG). Never Liquipedia.",
          ),
        sourceUrl: sourceUrlSchema,
        teamId: z.uuid().describe("Team UUID."),
        variant: z
          .enum(TEAM_LOGO_VARIANTS)
          .describe("light for display on light backgrounds, dark for dark backgrounds."),
      },
      name: "upload_team_logo",
      permission: "teams.manage",
      write: true,
    }),

    defineTool({
      description: `Propose a dated former name of a team. Nothing changes until a staff member approves it in the admin app; periods of one team must not overlap. Read list_team_aliases and list_roster_proposals first. ${ALIAS_NOTE}`,
      handler: async ({ teamId, to, logoUrl, pandascoreId, sourceUrl, ...alias }, user) =>
        await propose(
          {
            alias: {
              ...alias,
              logoUrl: logoUrl ?? null,
              pandascoreId: pandascoreId ?? null,
              to: to ?? null,
            },
            kind: "add_team_alias",
            teamId,
          },
          sourceUrl,
          user.id,
        ),
      input: teamAliasInput,
      name: "add_team_alias",
      permission: "teams.manage",
      write: true,
    }),

    defineTool({
      description: `Propose correcting a team's former name. Take aliasId from list_team_aliases. Once approved, it replaces every field of the alias, so pass the ones to keep too; the sourceUrl becomes its source. ${ALIAS_NOTE}`,
      handler: async ({ teamId, aliasId, to, logoUrl, pandascoreId, sourceUrl, ...alias }, user) =>
        await propose(
          {
            alias: {
              ...alias,
              logoUrl: logoUrl ?? null,
              pandascoreId: pandascoreId ?? null,
              to: to ?? null,
            },
            aliasId,
            kind: "update_team_alias",
            teamId,
          },
          sourceUrl,
          user.id,
        ),
      input: {
        aliasId: z.uuid().describe("Alias UUID from list_team_aliases."),
        ...teamAliasInput,
      },
      name: "update_team_alias",
      permission: "teams.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose merging a duplicate player or team into the one to keep; the duplicate stays as a redirect to it instead of being deleted. Players: contracts, photos, awards and tournament rosters move to the kept player; fails when both are distinct PandaScore players or play for different current teams. Teams: contracts, current players and tournament participations move to the kept team, and the duplicate becomes inactive; fails when both teams played in the same tournament or are distinct PandaScore teams. Merging players requires players.manage, merging teams teams.manage.",
      handler: async ({ entity, keptId, duplicateId, sourceUrl }, user) => {
        const change = {
          duplicateId,
          keptId,
          kind: MERGE_KINDS[entity],
        } satisfies RosterChange;

        requireChangePermission(user, change);

        return await propose(change, sourceUrl, user.id);
      },
      input: {
        duplicateId: z.uuid().describe("UUID of the duplicate to merge into the kept one."),
        entity: z.enum(["player", "team"]).describe("What to merge."),
        keptId: z.uuid().describe("UUID of the player or team to keep."),
        sourceUrl: sourceUrlSchema,
      },
      name: "merge",
      permission: ["players.manage", "teams.manage"],
      write: true,
    }),

    defineTool({
      description:
        "Propose recording a dated contract in a player's career, such as a past stint with a former team. Run list_contracts and list_roster_proposals first. Only record periods the source states. A contract without endDate must be with the player's current team; use add_player_to_team for a new move. Once approved, it fails if it overlaps another contract with the same team.",
      handler: async ({ playerId, teamId, startDate, endDate, role, sourceUrl }, user) => {
        if (endDate !== undefined && endDate !== "" && endDate < startDate) {
          throw new InvalidInputError("endDate must not precede startDate.");
        }

        return await propose(
          { contractRole: role, endDate, kind: "create_contract", playerId, startDate, teamId },
          sourceUrl,
          user.id,
        );
      },
      input: {
        endDate: contractDateSchema
          .optional()
          .describe("Date the player left (YYYY-MM-DD). Omit only for the current team."),
        playerId: z.uuid().describe("Player UUID."),
        role: contractRoleSchema.optional(),
        sourceUrl: sourceUrlSchema,
        startDate: contractDateSchema.describe("Date the player joined (YYYY-MM-DD)."),
        teamId: z.uuid().describe("Team UUID."),
      },
      name: "create_contract",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose correcting a contract's team, dates, or role. Take contractId from list_contracts. Pass null as endDate to reopen the contract, only for the player's current team. The sourceUrl becomes the arrival source when teamId or startDate is given and the departure source when endDate is given, so passing the unchanged startDate or endDate corrects only that source. Contracts are never deleted through the MCP.",
      handler: async (
        { playerId, contractId, teamId, startDate, endDate, role, sourceUrl },
        user,
      ) => {
        requireUpdateFields({ endDate, role, startDate, teamId });

        return await propose(
          {
            contractId,
            contractRole: role,
            endDate,
            kind: "update_contract",
            playerId,
            startDate,
            teamId,
          },
          sourceUrl,
          user.id,
        );
      },
      input: {
        contractId: z.uuid().describe("Contract UUID from list_contracts."),
        endDate: contractDateSchema
          .nullable()
          .optional()
          .describe("Corrected end date (YYYY-MM-DD), or null to reopen."),
        playerId: z.uuid().describe("UUID of the player the contract belongs to."),
        role: contractRoleSchema.optional(),
        sourceUrl: sourceUrlSchema,
        startDate: contractDateSchema.optional().describe("Corrected start date (YYYY-MM-DD)."),
        teamId: z.uuid().optional().describe("Corrected team UUID."),
      },
      name: "update_contract",
      permission: "players.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose a player award of one tournament stage. Only propose awards the organiser officially announced. Use mvp for the tournament or World Championship MVP and grand_finals_mvp for a separate Grand Finals MVP. Read get_tournament_awards first: a stage holds several awards but at most one of each type, so an approved award replaces the stage's award of the same type; propose it again to correct the player or team. To correct only its source, use set_source with target award. The team must be a participant of the stage and the player must be on that team's stage roster. start.gg tournaments are refused.",
      handler: async ({ tournamentId, teamId, playerId, awardType, sourceUrl }, user) =>
        await propose(
          { awardType, kind: "award_player", playerId, teamId, tournamentId },
          sourceUrl,
          user.id,
        ),
      input: {
        awardType: z
          .enum(PLAYER_AWARD_TYPES)
          .describe(
            "Award type: mvp, grand_finals_mvp, offensive_mvp, defensive_mvp or breakthrough_player.",
          ),
        playerId: z.uuid().describe("Player UUID."),
        sourceUrl: sourceUrlSchema,
        teamId: z.uuid().describe("UUID of the team the player represented."),
        tournamentId: z.uuid().describe("Tournament stage UUID."),
      },
      name: "propose_player_award",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose a player award of a season or league rather than of one tournament stage: season_mvp for the Season MVP, regular_season_mvp for the Regular Season MVP and regional_mvp for the MVP of one region. Only propose awards announced by an official account (RLEsports, BLAST, the organiser or the league). Staff create seasons in the admin app; read list_seasons and get_season first. A season holds one award of each type and one regional_mvp per region.",
      handler: async ({ seasonId, playerId, awardType, region, presentedBy, sourceUrl }, user) =>
        await propose(
          { awardType, kind: "award_season_player", playerId, presentedBy, region, seasonId },
          sourceUrl,
          user.id,
        ),
      input: {
        awardType: z
          .enum(SEASON_AWARD_TYPES)
          .describe("Award type: season_mvp, regular_season_mvp or regional_mvp."),
        playerId: z.uuid().describe("Player UUID."),
        presentedBy: z
          .string()
          .trim()
          .min(1)
          .max(SEASON_AWARD_PRESENTER_MAX_LENGTH)
          .optional()
          .describe("Partner presenting the award when the announcement names one (e.g. Ally)."),
        region: z
          .string()
          .trim()
          .min(1)
          .max(SEASON_AWARD_REGION_MAX_LENGTH)
          .optional()
          .describe(
            "Region as the announcement names it (e.g. Europe). Required for regional_mvp, optional for regular_season_mvp and refused for season_mvp.",
          ),
        seasonId: z.uuid().describe("Season UUID from list_seasons."),
        sourceUrl: sourceUrlSchema
          .max(SEASON_AWARD_SOURCE_URL_MAX_LENGTH)
          .describe(
            "Required official announcement of the award: an RLEsports, BLAST, organiser or league post or page. Never Liquipedia.",
          ),
      },
      name: "propose_season_award",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description: `Propose the live streams of a tournament event, a tournament stage, or one match broadcast on another channel than its tournament (a B stream, a regional channel). Nothing changes until a staff member approves it in the admin app. Read get_event or get_tournament first. ${STREAMS_NOTE}`,
      handler: async ({ target, id, streams, sourceUrl }, user) =>
        await propose(streamsChange(target, id, streams), sourceUrl, user.id),
      input: {
        id: z.uuid().describe("UUID of the event, tournament stage or match."),
        sourceUrl: sourceUrlSchema,
        streams: streamsSchema,
        target: z
          .enum(["event", "tournament", "match"])
          .describe("Whether id is an event, a tournament stage or a match."),
      },
      name: "set_streams",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose the lineups of one match (series): for each participant, the players who actually played, substitutes and stand-ins included. Nothing changes until a staff member approves it in the admin app; once approved it replaces every lineup of the match, and a participant left out has no lineup. Read get_tournament for the participant ids and rosters and get_match_lineups for the current lineups. A player outside the participant's tournament roster is shown as a stand-in. Every player must already exist: use search_players, and create_player first if needed. start.gg matches and start.gg sources are refused.",
      handler: async ({ matchId, lineups, sourceUrl }, user) =>
        await propose({ kind: "set_match_lineups", lineups, matchId }, sourceUrl, user.id),
      input: {
        lineups: z
          .array(
            z.object({
              participantId: z
                .string()
                .min(1)
                .describe(
                  "Tournament participant id of one side of the match, from get_tournament.",
                ),
              playerIds: z
                .array(z.uuid())
                .max(MAX_LINEUP_PLAYERS)
                .describe("Player UUIDs who played for this participant, in lineup order."),
            }),
          )
          .max(2)
          .describe("One entry per side of the match."),
        matchId: z.uuid().describe("Match UUID."),
        sourceUrl: sourceUrlSchema,
      },
      name: "set_match_lineups",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose correcting the roster of one team participant of a tournament stage: the players who played the stage for that team. Works on any stage, PandaScore included. Nothing changes until a staff member approves it in the admin app; once approved it replaces that participant's roster, records sourceUrl as its roster source, and later PandaScore syncs keep it instead of the imported roster. Read get_tournament for the participants and their current rosters. Every player must already exist: use search_players, and create_player first if needed.",
      handler: async ({ tournamentId, teamId, playerIds, sourceUrl }, user) =>
        await propose(
          { kind: "set_tournament_roster", playerIds, teamId, tournamentId },
          sourceUrl,
          user.id,
        ),
      input: {
        playerIds: z
          .array(z.uuid())
          .min(1)
          .describe("Player UUIDs who played the stage for this team, each listed once."),
        sourceUrl: sourceUrlSchema,
        teamId: z.uuid().describe("Team UUID of a participant of the stage, from get_tournament."),
        tournamentId: z.uuid().describe("Tournament (stage) UUID."),
      },
      name: "set_tournament_roster",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose the official points scale of one tournament stage in a points circuit, adding the stage to the circuit if needed; once approved it replaces the stage's whole settings. Nothing changes until a staff member approves it in the admin app. Points are then computed from the final placements of that stage (PandaScore standings) and from the final placements listed in finishes. PandaScore, manual and start.gg stages are accepted. A start.gg stage counts only on staff surfaces: the public site, get_circuit and list_circuits never show it or its points. Read get_circuit and get_tournament first.",
      handler: async (
        { circuitId, tournamentId, scale, worldwide, regionTeamIds, finishes, sourceUrl },
        user,
      ) =>
        await propose(
          {
            circuitId,
            finishes,
            kind: "set_circuit_stage_scale",
            regionTeamIds,
            scale,
            tournamentId,
            worldwide,
          },
          sourceUrl,
          user.id,
        ),
      input: {
        circuitId: z.uuid().describe("Circuit UUID from list_circuits or create_circuit."),
        finishes: circuitFinishesSchema.optional(),
        regionTeamIds: circuitRegionTeamsSchema.optional(),
        scale: circuitScaleSchema,
        sourceUrl: circuitSourceUrlSchema,
        tournamentId: z
          .uuid()
          .describe("Tournament stage UUID, usually the final stage (playoffs) of the event."),
        worldwide: circuitWorldwideSchema.optional(),
      },
      name: "set_circuit_stage_scale",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description:
        "Propose deleting a match, a team, a tournament stage or a whole event that should not exist. Nothing is deleted until a staff member approves it in the admin app. Run list_roster_proposals first to avoid proposing it twice. A match, such as a series imported twice, goes with its scores, incoming bracket links and game stats; PandaScore and start.gg matches are refused, and so are matches with pick'em picks, comments or bracket matches fed by them. A team created by mistake is deleted only when it is not from PandaScore and has no current players, contracts, tournament participations, matches or prizes; with mergeIntoTeamId, approval merges it into that team instead and it stays as a redirect. Run search_teams first. A stage, or an event with all its stages, such as a duplicate import, goes with its matches, games, stats, rosters, prizes, awards, streams, viewership, picks and comments, and an event left without stages goes too; players, teams, contracts and leagues stay. The proposal records a summary of what would be deleted. A deleted PandaScore stage or event is not imported again until staff lift its exclusion in the admin app. start.gg stages and events are refused. Read get_tournament or get_event first. Deleting a team requires teams.manage; the rest tournaments.manage.",
      handler: async ({ entity, id, reason, sourceUrl, mergeIntoTeamId }, user) => {
        if (entity !== "team" && mergeIntoTeamId !== undefined) {
          throw new InvalidInputError("mergeIntoTeamId only applies to a team");
        }

        const change = deletionChange(entity, id, reason, mergeIntoTeamId);
        requireChangePermission(user, change);

        return proposed(
          await rosterProposalService.propose(change, sourceUrl ?? "", user.id),
          sourceUrl,
        );
      },
      input: {
        entity: z.enum(DELETABLE_ENTITIES).describe("What to delete."),
        id: z.uuid().describe("UUID of the match, team, tournament stage or event to delete."),
        mergeIntoTeamId: z
          .uuid()
          .optional()
          .describe(
            "Teams only: UUID of the team this one duplicates. Its references move there on approval.",
          ),
        reason: reasonSchema,
        sourceUrl: sourceUrlSchema
          .optional()
          .describe(
            "Optional public source, such as the official bracket showing the correct results. Never Liquipedia.",
          ),
      },
      name: "propose_delete",
      permission: ["tournaments.manage", "teams.manage"],
      write: true,
    }),

    defineTool({
      description: `Propose the viewership of a tournament event or of one match: peak and average viewers, with the source credited on the site. Nothing changes until a staff member approves it in the admin app. Read get_event first for an event. ${VIEWERSHIP_NOTE}`,
      handler: async ({ target, id, averageViewers, measuredAt, sourceUrl, ...rest }, user) => {
        const viewership = {
          ...rest,
          averageViewers: averageViewers ?? null,
          measuredAt: measuredAt ?? null,
          sourceUrl,
        };

        return await propose(
          target === "event"
            ? { eventId: id, kind: "set_event_viewership", viewership }
            : { kind: "set_match_viewership", matchId: id, viewership },
          sourceUrl,
          user.id,
        );
      },
      input: {
        id: z.uuid().describe("UUID of the event or match."),
        target: z.enum(["event", "match"]).describe("Whether id is an event or a match."),
        ...viewershipInput,
      },
      name: "set_viewership",
      permission: "tournaments.manage",
      write: true,
    }),

    defineTool({
      description: `List every staff-reviewed proposal (players, teams, contracts, prizes, awards, streams, lineups, viewership, circuits, deletions, PandaScore links), ${DEFAULT_PROPOSAL_STATUS} by default, with its change, status, author and sourceUrl. Check pending proposals before proposing a change so the same change is not proposed twice. A link_pandascore proposal comes from the PandaScore sync (author "${PANDASCORE_SYNC_AUTHOR}") when it is unsure which manual stage a PandaScore tournament is: it names the best manual candidate, the PandaScore tournament and the confidence (0 to 1); approving it links them like sync_pandascore with pandascoreId and tournamentId. Applied proposals carry the created or updated entityId.`,
      handler: async ({ status }) => {
        const { proposals, names } = await rosterProposalService.list(
          status ?? DEFAULT_PROPOSAL_STATUS,
        );

        return {
          names,
          proposals: proposals.map((proposal) => ({
            change: redistributableChange(proposal.change, proposal.sourceUrl),
            createdAt: proposal.createdAt,
            entityId: proposal.entityId,
            id: proposal.id,
            proposedBy:
              proposal.proposedById === null
                ? PANDASCORE_SYNC_AUTHOR
                : (names[proposal.proposedById] ?? proposal.proposedById),
            sourceUrl: proposal.sourceUrl,
            status: proposal.status,
          })),
        };
      },
      input: {
        status: z
          .enum(ROSTER_PROPOSAL_STATUSES)
          .optional()
          .describe(`Proposal status (default ${DEFAULT_PROPOSAL_STATUS}).`),
      },
      name: "list_roster_proposals",
      permission: ROSTER_PROPOSAL_PERMISSIONS,
    }),
  ];
};
