import type { RosterChange } from "@sarpbc/types";

const PREFIX = "proposal:";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** The whole value is a reference, so a name or a URL that merely contains one is never read as one. */
export const PROPOSAL_REF_PATTERN = new RegExp(`^${PREFIX}(?<id>${UUID})$`, "iu");

/** Kinds whose approval creates the entity a later proposal may name before it exists. */
export const REFERENCEABLE_KINDS = {
  create_player: "players",
  create_team: "teams",
} as const satisfies Partial<Record<RosterChange["kind"], "players" | "teams">>;

export type ReferenceableKind = keyof typeof REFERENCEABLE_KINDS;

/** Stands for the player or team a pending create proposal makes once approved. */
export const proposalRef = (proposalId: string) => `${PREFIX}${proposalId}`;

export const proposalRefId = (value: string) =>
  PROPOSAL_REF_PATTERN.exec(value)?.groups?.id ?? null;

export const isProposalRef = (value: string) => PROPOSAL_REF_PATTERN.test(value);

export const isReferenceable = (kind: RosterChange["kind"]): kind is ReferenceableKind =>
  kind in REFERENCEABLE_KINDS;
