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

interface Named {
  id: string;
  name: string;
  slug: string;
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

  const addEntities = async <Entity extends Named>(
    tokens: readonly string[] | undefined,
    noun: "Team" | "Player",
    lookup: IdOrSlugLookup<Entity>,
    participantOf: ReadonlyMap<string, TournamentParticipant>,
    notRegistered: (entity: Entity) => string,
  ) => {
    const field = noun === "Team" ? "teams" : "players";

    await mapSequentially(tokens ?? [], async (token) => {
      const asParticipant = byParticipantId.get(token);

      if (asParticipant) {
        throw new InvalidInputError(
          `"${token}" is a tournament participant id for ${participantName(asParticipant)}. Pass it in participantIds, or pass a slug in ${field}.`,
        );
      }

      const entity = await findByIdOrSlug(lookup, token);

      if (!entity) {
        throw new NotFoundError(
          `${noun} "${token}" was not found. Use search_${field} to find the slug or id.`,
        );
      }

      const participant = participantOf.get(entity.id);

      if (!participant) {
        throw new InvalidInputError(notRegistered(entity));
      }

      add(participant);
    });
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

  await addEntities(
    input.teams,
    "Team",
    lookups.teams,
    byTeamId,
    (team) =>
      `Team "${team.name}" (${team.slug}) is not registered in "${tournament.name}". Register it with update_tournament, or read participants from get_tournament.`,
  );
  await addEntities(
    input.players,
    "Player",
    lookups.players,
    byPlayerId,
    (player) =>
      `Player "${player.name}" (${player.slug}) is not a participant of "${tournament.name}" without a team. Register them with update_tournament playerParticipants, or read participants from get_tournament.`,
  );

  if (resolved.length > 2) {
    throw new InvalidInputError(
      "A match has two sides. Pass at most two participants across participantIds, teams and players.",
    );
  }

  return resolved;
};
