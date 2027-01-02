import { participantName } from "@sarpbc/utils";
import type { NamedParticipant } from "@sarpbc/utils";
import type { PendingMatchSide } from "@sarpbc/types";

export const slotName = (participants: readonly NamedParticipant[] | undefined, index: number) => {
  const participant = participants?.[index];

  return participant ? participantName(participant) || undefined : undefined;
};

export const pendingSlotCandidates = (
  participants: readonly unknown[] | undefined,
  pendingSides: readonly PendingMatchSide[] | undefined,
  index: number,
) => {
  const known = participants?.length ?? 0;

  return index < known
    ? undefined
    : pendingSides?.toSorted((a, b) => a.slot - b.slot)[index - known]?.candidates;
};
