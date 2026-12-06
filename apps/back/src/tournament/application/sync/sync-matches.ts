import { mapSequentially } from "../../../common/application/sequentially";
import { pairMatches } from "../../domain/match-reconciliation";
import type { Tournament } from "../../domain/tournament";
import type { TournamentParticipant } from "../../domain/tournament-participant";
import type { UpsertMatchCommand } from "../feed";
import { upsertSyncedMatchInTransaction } from "../match/write-match";
import type { CompetitionWriteScope } from "../ports";

/** A participant's team follows a PandaScore id itself or through one of its former names. */
export const participantOfPandascoreTeam = (
  participants: readonly TournamentParticipant[],
  pandascoreTeamId: number | null,
) =>
  pandascoreTeamId === null
    ? undefined
    : participants.find(
        ({ team }) =>
          team !== null &&
          (team.pandascoreId === pandascoreTeamId ||
            team.aliases.some((alias) => alias.pandascoreId === pandascoreTeamId)),
      );

const opponentParticipantIds = (
  command: UpsertMatchCommand,
  participants: TournamentParticipant[],
) => {
  const ids =
    command.opponentPandascoreIds?.length !== undefined &&
    command.opponentPandascoreIds.length !== 0
      ? command.opponentPandascoreIds.map((id) => participantOfPandascoreTeam(participants, id)?.id)
      : command.opponentSlugs.map((slug) => participants.find((p) => p.team?.slug === slug)?.id);

  return ids.filter((id): id is string => Boolean(id));
};

interface ResolvedCommand {
  command: UpsertMatchCommand;
  participantIds: string[];
}

const reconcile = async (
  scope: CompetitionWriteScope,
  tournament: Tournament,
  resolved: readonly ResolvedCommand[],
  preclaimed: ReadonlyMap<number, string>,
) => {
  const claims = new Map(preclaimed);

  const known = await mapSequentially(resolved, async (entry) => ({
    entry,
    known:
      claims.has(entry.command.pandascoreId) ||
      (await scope.matches.byPandascoreId(entry.command.pandascoreId)) !== null,
  }));

  const unknown = known.flatMap(({ entry, known: found }) => (found ? [] : [entry]));

  if (unknown.length === 0) {
    return { claims, created: 0 };
  }

  const taken = new Set(claims.values());
  const unclaimed = await scope.matches.unclaimed(tournament.id);
  const local = unclaimed.filter(({ id }) => !taken.has(id));

  const pairs = pairMatches(
    unknown.map(({ command, participantIds }) => ({
      beginAt: command.beginAt ?? null,
      id: String(command.pandascoreId),
      name: command.name,
      sides: participantIds,
    })),
    local.map((match) => ({
      beginAt: match.beginAt,
      id: match.id,
      name: match.name,
      sides: match.participants.map(({ id }) => id),
    })),
  );

  for (const { command } of unknown) {
    const matchId = pairs.get(String(command.pandascoreId));

    if (matchId !== undefined) {
      claims.set(command.pandascoreId, matchId);
    }
  }

  return { claims, created: unknown.length - pairs.size };
};

/**
 * Writes the PandaScore matches of a stage. A match unknown by its PandaScore id claims the manual
 * match of the stage with the same two teams in the same round, or the one `preclaimed` names;
 * the others are created. Manual matches left unpaired stay as they are.
 */
export const applyMatches = async (
  scope: CompetitionWriteScope,
  tournament: Tournament,
  commands: UpsertMatchCommand[],
  preclaimed: ReadonlyMap<number, string> = new Map(),
) => {
  const participants = await scope.tournaments.participants(tournament.id);

  // WARNING: bracket links only resolve to matches already written, so earlier matches go first.
  const resolved = commands
    .toSorted((a, b) => (a.beginAt?.getTime() ?? 0) - (b.beginAt?.getTime() ?? 0))
    .flatMap((command) =>
      command.beginAt
        ? [{ command, participantIds: opponentParticipantIds(command, participants) }]
        : [],
    );

  const { claims, created } = await reconcile(scope, tournament, resolved, preclaimed);

  const decided = await mapSequentially(resolved, async ({ command, participantIds }) => {
    const match = await upsertSyncedMatchInTransaction(scope.matches, tournament.id, {
      ...command,
      claimMatchId: claims.get(command.pandascoreId),
      forfeitWinnerId:
        command.forfeit && command.winnerPandascoreTeamId !== null
          ? (participantOfPandascoreTeam(participants, command.winnerPandascoreTeamId)?.id ?? null)
          : null,
      participantIds,
      results: command.results.map((r) => ({
        participantId: participantOfPandascoreTeam(participants, r.teamPandascoreId)?.id ?? null,
        score: r.score,
      })),
    });

    return match.isDecided() ? match.id : null;
  });

  return {
    claimed: resolved.filter(({ command }) => claims.has(command.pandascoreId)).length,
    created,
    decided: decided.filter((id): id is string => id !== null),
  };
};
