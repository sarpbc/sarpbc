import { mapSequentially } from "../../../common/application/sequentially";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { pairMatches } from "../../domain/match-reconciliation";
import type { Tournament } from "../../domain/tournament";
import { removeStages } from "../competition-deletion.service";
import type { CompetitionWriteScope, MergeStageMatch, MovedAttachments } from "../ports";
import type { MergedDuplicate } from "./sync-applied";

const NOTHING_MOVED = {
  comments: 0,
  games: 0,
  lineups: 0,
  picks: 0,
  streams: 0,
  viewership: 0,
  vods: 0,
} satisfies MovedAttachments;

const addMoved = (a: MovedAttachments, b: MovedAttachments) =>
  ({
    comments: a.comments + b.comments,
    games: a.games + b.games,
    lineups: a.lineups + b.lineups,
    picks: a.picks + b.picks,
    streams: a.streams + b.streams,
    viewership: a.viewership + b.viewership,
    vods: a.vods + b.vods,
  }) satisfies MovedAttachments;

const totalMoved = (moved: readonly MovedAttachments[]) => {
  let total: MovedAttachments = NOTHING_MOVED;

  for (const each of moved) {
    total = addMoved(total, each);
  }

  return total;
};

const byTeams = (match: MergeStageMatch) => ({
  beginAt: match.beginAt,
  id: match.id,
  name: match.name,
  sides: match.participants.map(({ id, teamId }) => teamId ?? `participant:${id}`),
});

const requireManual = async (scope: CompetitionWriteScope, id: string, duplicateId: string) => {
  const manual = await scope.tournaments.load(id);

  if (!manual) {
    throw new NotFoundError(`Tournament with id "${id}" was not found.`);
  }

  if (manual.source !== "manual" || manual.pandascoreId !== null) {
    throw new InvalidInputError(
      `Only a manual tournament can take the place of the PandaScore stage ${duplicateId}; this one is source=${manual.source}.`,
    );
  }

  return manual;
};

/**
 * Folds a stage PandaScore already imported into the manual stage it duplicates, before that
 * manual stage is linked. Each duplicate match that is a manual match gives it its attachments and
 * is removed, so the manual match claims its PandaScore id; the others move into the manual stage
 * with their PandaScore ids. The emptied duplicate goes, and its event when it holds nothing else,
 * which frees its slug. No PandaScore exclusion is recorded.
 */
export const mergeDuplicateStage = async (
  scope: CompetitionWriteScope,
  duplicate: Tournament,
  manualId: string,
) => {
  const manual = await requireManual(scope, manualId, duplicate.id);
  const duplicateMatches = await scope.merges.matches(duplicate.id);
  const manualMatches = await scope.merges.matches(manual.id);
  const duplicateParticipants = await scope.merges.participants(duplicate.id);
  const manualParticipants = await scope.merges.participants(manual.id);

  const pairs = pairMatches(
    duplicateMatches.map(byTeams),
    manualMatches.filter(({ pandascoreId }) => pandascoreId === null).map(byTeams),
  );

  const manualSeats = new Map(
    manualParticipants.flatMap(({ id, teamId }) => (teamId === null ? [] : [[teamId, id]])),
  );

  const seats = new Map(
    duplicateParticipants.flatMap(({ id, teamId }) => {
      const seat = teamId === null ? undefined : manualSeats.get(teamId);

      return seat === undefined ? [] : [[id, seat]];
    }),
  );

  const moved = await mapSequentially(
    [...pairs],
    async ([from, to]) => await scope.merges.moveAttachments(from, to, seats),
  );

  const unpaired = duplicateMatches.filter(({ id }) => !pairs.has(id));

  const unseated = [
    ...new Set(
      unpaired.flatMap(({ participants }) =>
        participants.flatMap(({ id }) => (seats.has(id) ? [] : [id])),
      ),
    ),
  ];

  await mapSequentially(unseated, async (id) => {
    await scope.merges.moveParticipant(id, manual.id);
    seats.set(id, id);
  });
  await mapSequentially(unpaired, async ({ id }) => {
    await scope.merges.moveMatch(id, manual.id, seats);
  });
  await removeStages(scope, [duplicate.id]);

  const remaining = await scope.events.stages(duplicate.event.id);
  const removedEvent = remaining.length === 0;

  if (removedEvent) {
    await scope.merges.removeEvent(duplicate.event.id);
  }

  const preclaims = new Map(
    duplicateMatches.flatMap(({ id, pandascoreId }) => {
      const to = pairs.get(id);

      return pandascoreId === null || to === undefined ? [] : [[pandascoreId, to]];
    }),
  );

  return {
    merged: {
      attachments: totalMoved(moved),
      eventId: duplicate.event.id,
      movedMatches: unpaired.length,
      pairedMatches: pairs.size,
      removedEvent,
      stageId: duplicate.id,
    } satisfies MergedDuplicate,
    preclaims,
  };
};
