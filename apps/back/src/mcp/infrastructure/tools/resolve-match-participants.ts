import { participantName } from "@sarpbc/utils";
import { mapSequentially } from "../../../common/application/sequentially";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import type { Player } from "../../../roster/domain/player";
import type { Team } from "../../../roster/domain/team";
import type { Tournament } from "../../../tournament/domain/tournament";
import type { TournamentParticipant } from "../../../tournament/domain/tournament-participant";
import { findByIdOrSlug } from "./find-by-id-or-slug";
import type { IdOrSlugLookup } from "./find-by-id-or-slug";

export interface MatchParticipantsInput {
  participantIds?: readonly (string | null)[];
  teams?: readonly string[];
  players?: readonly string[];
}

export interface MatchParticipantLookups {
  teams: IdOrSlugLookup<Team>;
  players: IdOrSlugLookup<Player>;
}

export const resolveMatchParticipantIds = async (
  tournament: Tournament,
  input: MatchParticipantsInput,
  lookups: MatchParticipantLookups,
) => {
  const byParticipantId = new Map(
    tournament.participants.map((participant) => [participant.id, participant]),
  );

  const byTeamId = new Map(
    tournament.participants.flatMap((participant) =>
      participant.team ? [[participant.team.id, participant] as const] : [],
    ),
  );

  const byPlayerId = new Map(
    tournament.participants.flatMap((participant) =>
      participant.team
        ? []
        : participant.players.map((player) => [player.id, participant] as const),
    ),
  );

  const resolved: (TournamentParticipant | null)[] = [];
  const seen = new Set<string>();

  const add = (participant: TournamentParticipant) => {
    if (seen.has(participant.id)) {
      throw new InvalidInputError(
        `${participantName(participant)} is named twice. Each participant can only play a match once.`,
      );
    }

    seen.add(participant.id);
    resolved.push(participant);
  };

  const rejectParticipantId = (token: string, field: "teams" | "players") => {
    const asParticipant = byParticipantId.get(token);

    if (!asParticipant) {
      return;
    }

    throw new InvalidInputError(
      `"${token}" is a tournament participant id for ${participantName(asParticipant)}. Pass it in participantIds, or pass a slug in ${field}.`,
    );
  };

  for (const id of input.participantIds ?? []) {
    if (id === null) {
      resolved.push(null);
      continue;
    }

    const participant = byParticipantId.get(id);

    if (!participant) {
      throw new InvalidInputError(
        `Participant "${id}" is not registered in this tournament. Read participants from get_tournament, or pass the team or player slug in teams or players.`,
      );
    }

    add(participant);
  }

  const teamTokens = input.teams ?? [];

  const foundTeams = await mapSequentially(
    teamTokens,
    async (token) => await findByIdOrSlug(lookups.teams, token),
  );

  for (const [index, token] of teamTokens.entries()) {
    rejectParticipantId(token, "teams");
    const team = foundTeams[index];

    if (!team) {
      throw new NotFoundError(
        `Team "${token}" was not found. Use search_teams to find the slug or id.`,
      );
    }

    const participant = byTeamId.get(team.id);

    if (!participant) {
      throw new InvalidInputError(
        `Team "${team.name}" (${team.slug}) is not registered in "${tournament.name}". Register it with update_tournament, or read participants from get_tournament.`,
      );
    }

    add(participant);
  }

  const playerTokens = input.players ?? [];

  const foundPlayers = await mapSequentially(
    playerTokens,
    async (token) => await findByIdOrSlug(lookups.players, token),
  );

  for (const [index, token] of playerTokens.entries()) {
    rejectParticipantId(token, "players");
    const player = foundPlayers[index];

    if (!player) {
      throw new NotFoundError(
        `Player "${token}" was not found. Use search_players to find the slug or id.`,
      );
    }

    const participant = byPlayerId.get(player.id);

    if (!participant) {
      throw new InvalidInputError(
        `Player "${player.name}" (${player.slug}) is not a participant of "${tournament.name}" without a team. Register them with update_tournament playerParticipants, or read participants from get_tournament.`,
      );
    }

    add(participant);
  }

  if (resolved.length > 2) {
    throw new InvalidInputError(
      "A match has two sides. Pass at most two participants across participantIds, teams and players.",
    );
  }

  return resolved;
};
