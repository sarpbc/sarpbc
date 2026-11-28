import { z } from "zod";
import type { StaffPermission } from "@sarpbc/types";
import type { PlayerService } from "../../../roster/application/player.service";
import type { TeamService } from "../../../roster/application/team.service";
import type { ManualCatalogService } from "../../../tournament/application/manual-catalog.service";
import type { ManualTournamentService } from "../../../tournament/application/manual-tournament.service";
import type { MatchService } from "../../../tournament/application/match/match.service";
import type { PlayerAwardService } from "../../../tournament/application/player-award.service";
import type { SeasonService } from "../../../season/application/season.service";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { defineTool } from "../define-tool";
import { mapMatchListResponse } from "../mappers";
import { eventUrl, playerUrl, teamUrl, tournamentUrl } from "../urls";
import { requirePermission } from "./proposals";
import { dataSourceUrlField } from "./tool-input";

const SOURCE_TARGETS = [
  "match",
  "tournament",
  "event",
  "league",
  "team",
  "player",
  "award",
  "season_award",
] as const;

type SourceTarget = (typeof SOURCE_TARGETS)[number];

const targetPermission = (target: SourceTarget) => {
  switch (target) {
    case "match":
    case "tournament":
    case "event":
    case "league":
    case "award":
    case "season_award": {
      return "tournaments.manage" satisfies StaffPermission;
    }

    case "team": {
      return "teams.manage" satisfies StaffPermission;
    }

    case "player": {
      return "players.manage" satisfies StaffPermission;
    }

    default: {
      const exhaustive: never = target;

      return exhaustive;
    }
  }
};

export interface SourceToolServices {
  matchService: Pick<MatchService, "setSource">;
  manualTournamentService: Pick<ManualTournamentService, "setSource">;
  catalogService: Pick<ManualCatalogService, "setEventSource" | "setLeagueSource">;
  playerAwardService: Pick<PlayerAwardService, "setSource">;
  teamService: Pick<TeamService, "update">;
  playerService: Pick<PlayerService, "update">;
  seasonService: Pick<SeasonService, "setAwardSource">;
}

export const sourceTools = ({
  matchService,
  manualTournamentService,
  catalogService,
  playerAwardService,
  teamService,
  playerService,
  seasonService,
}: SourceToolServices) => {
  const setSource = async (target: SourceTarget, id: string, sourceUrl: string | null) => {
    switch (target) {
      case "match": {
        const match = await matchService.setSource(id, sourceUrl);

        return mapMatchListResponse(match);
      }

      case "tournament": {
        const tournament = await manualTournamentService.setSource(id, sourceUrl);

        return {
          id: tournament.id,
          name: tournament.name,
          sourceUrl: tournament.sourceUrl,
          url: tournamentUrl(tournament),
        };
      }

      case "event": {
        const { event } = await catalogService.setEventSource(id, sourceUrl);

        return {
          id: event.id,
          name: event.name,
          sourceUrl: event.sourceUrl,
          url: eventUrl(event.slug),
        };
      }

      case "league": {
        const league = await catalogService.setLeagueSource(id, sourceUrl);

        return { id: league.id, name: league.name, sourceUrl: league.sourceUrl };
      }

      case "team": {
        const team = await teamService.update(id, { sourceUrl });

        return { id: team.id, name: team.name, sourceUrl: team.sourceUrl, url: teamUrl(team.slug) };
      }

      case "player": {
        const player = await playerService.update(id, { sourceUrl });

        return {
          id: player.id,
          name: player.name,
          sourceUrl: player.sourceUrl,
          url: playerUrl(player.slug),
        };
      }

      case "award": {
        const award = await playerAwardService.setSource(id, sourceUrl);

        return {
          awardType: award.awardType,
          id: award.id,
          player: award.player.name,
          sourceUrl: award.sourceUrl,
        };
      }

      case "season_award": {
        if (sourceUrl === null) {
          throw new InvalidInputError("A season award always keeps an official source.");
        }

        const award = await seasonService.setAwardSource(id, sourceUrl);

        return {
          awardType: award.awardType,
          id: award.id,
          player: award.player.name,
          sourceUrl: award.sourceUrl,
        };
      }

      default: {
        const exhaustive: never = target;

        return exhaustive;
      }
    }
  };

  return [
    defineTool({
      description:
        "Record, replace or clear only the public source of one entity, without changing any of its values: where a match's schedule, sides or score, a stage's format, dates, participants or results, an event's or a league's details, a team's or a player's profile, a stage award or a season award was taken from. A season award source cannot be cleared. Works on PandaScore entities too: the sync never overwrites a source. To change a value, use the entity's update tool or proposal; prize rows take update_tournament_prize with an empty patch, stage rosters set_tournament_roster, contracts update_contract and team former names update_team_alias. Changing a team source requires teams.manage, a player source players.manage, any other target tournaments.manage.",
      handler: async ({ target, id, sourceUrl }, user) => {
        requirePermission(user, targetPermission(target));
        const result = await setSource(target, id, sourceUrl);

        return { entityId: result.id, result, sourceUrl: result.sourceUrl ?? undefined };
      },
      input: {
        id: z
          .string()
          .min(1)
          .describe(
            "UUID of the entity: a match, a tournament stage, an event, a league, a team, a player, a stage award (the id get_tournament_awards returns) or a season award (the id get_season returns).",
          ),
        sourceUrl: dataSourceUrlField(
          "Public page the data was taken from: the organiser's announcement or rules, the official Rocket League rules, the team or player announcement, RLEsports, or the PandaScore or start.gg page. Never Liquipedia, a mirror of it or BLAST.tv. null clears it.",
        ).nullable(),
        target: z.enum(SOURCE_TARGETS).describe("Which kind of entity id names."),
      },
      name: "set_source",
      permission: ["tournaments.manage", "teams.manage", "players.manage"],
      write: true,
    }),
  ];
};
