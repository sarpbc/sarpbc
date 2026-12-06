import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import type { CompetitionFeed, CompetitionIncident } from "../../tournament/application/feed";
import { PandascoreApiClient } from "./pandascore-api.client";
import { standingSchema, tournamentSchema } from "./dto/tournament.dto";
import { matchSchema } from "./dto/match.dto";
import { incidentSchema } from "./dto/incident.dto";
import { toUpsertTournamentCommand } from "./mappers/pandascore-tournament.mapper";
import { toUpsertMatchCommand } from "./mappers/pandascore-match.mapper";
import { toUpsertTeamCommand } from "./mappers/pandascore-team.mapper";
import { toImportedPlayer } from "./mappers/pandascore-player.mapper";
import { toUpsertLeagueCommand } from "./mappers/pandascore-league.mapper";
import { toUpsertSerieCommand, parseProviderDeletion } from "./mappers/pandascore-serie.mapper";
import type { PandascoreJson } from "./pandascore-api.client";

const toTournament = (value: PandascoreJson) =>
  toUpsertTournamentCommand(tournamentSchema.parse(value));

const toMatch = (value: PandascoreJson) => toUpsertMatchCommand(matchSchema.parse(value));

type IncidentDto = z.infer<typeof incidentSchema>;

const upsertChange = (incident: Exclude<IncidentDto, { change_type: "deletion" }>) => {
  switch (incident.type) {
    case "tournament": {
      return { command: toUpsertTournamentCommand(incident.object), kind: incident.type };
    }

    case "match": {
      return { command: toUpsertMatchCommand(incident.object), kind: incident.type };
    }

    case "team": {
      return { command: toUpsertTeamCommand(incident.object), kind: incident.type };
    }

    case "player": {
      return { command: toImportedPlayer(incident.object), kind: incident.type };
    }

    case "league": {
      return { command: toUpsertLeagueCommand(incident.object), kind: incident.type };
    }

    case "serie": {
      return { command: toUpsertSerieCommand(incident.object), kind: incident.type };
    }

    default: {
      const exhaustive: never = incident;

      return exhaustive;
    }
  }
};

const toIncident = (value: PandascoreJson) => {
  const incident = incidentSchema.parse(value);
  const base = { id: incident.id, modifiedAt: new Date(incident.modified_at) };

  return (
    incident.change_type === "deletion"
      ? {
          ...base,
          changeType: incident.change_type,
          deletion: parseProviderDeletion(incident.object),
          kind: incident.type,
        }
      : { ...base, changeType: incident.change_type, ...upsertChange(incident) }
  ) satisfies CompetitionIncident;
};

@Injectable()
export class PandascoreCompetitionFeed implements CompetitionFeed {
  constructor(private readonly apiClient: PandascoreApiClient) {}

  async getTournaments() {
    const tournaments = await this.apiClient.getTournaments();

    return tournaments.map(toTournament);
  }

  async getTournamentById(id: number) {
    const value = await this.apiClient.getTournamentById(id);

    return value === null ? null : toTournament(value);
  }

  async getTournamentBrackets(id: number) {
    const brackets = await this.apiClient.getTournamentBrackets(id);

    return brackets.map(toMatch);
  }

  async getTournamentMatches(id: number) {
    const matches = await this.apiClient.getTournamentMatches(id);

    return matches.map(toMatch);
  }

  async getTournamentStandings(id: number) {
    const standings = await this.apiClient.getTournamentStandings(id);

    return (
      standings?.flatMap((value) => {
        const { rank, team } = standingSchema.parse(value);

        return team ? [{ rank, teamPandascoreId: team.id }] : [];
      }) ?? null
    );
  }

  async listIncidents(params: { since: Date }) {
    const incidents = await this.apiClient.listIncidents(params);

    return incidents.map(toIncident);
  }
}
