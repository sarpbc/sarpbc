import type { RosterChange, StaffPermission } from "@sarpbc/types";
import { requiredPermission } from "@sarpbc/utils";
import { ForbiddenError } from "../../../common/domain/errors/forbidden-error";
import type { McpUser } from "../mcp-user";
import type {
  ProposedChange,
  RosterProposalService,
} from "../../../roster-proposal/application/roster-proposal.service";
import {
  PROPOSAL_REF_PATTERN,
  isReferenceable,
  proposalRef,
} from "../../../roster-proposal/domain/proposal-ref";
import type { RosterProposal } from "../../../roster-proposal/domain/roster-proposal";
import { z } from "zod";
import { roleHasPermission } from "../../../user/domain/staff-access";
import { adminRosterProposalsUrl } from "../urls";
import { dataSourceUrlField } from "./tool-input";

const REVIEW_NOTE =
  "Nothing changed yet. A staff member must approve this proposal in the admin app before it applies.";

export const proposalSourceUrlSchema = dataSourceUrlField(
  "Required public source: the official team or player announcement, the official Rocket League rules, RLEsports, the PandaScore page, or the start.gg event. Never Liquipedia, a mirror of it or BLAST.tv. A start.gg source marks created players and teams as start.gg data; they stay public and readable through the MCP.",
);

export const entityIdField = (entity: "player" | "team", description: string) =>
  z
    .union([z.uuid(), z.string().regex(PROPOSAL_REF_PATTERN)])
    .describe(
      `${description} Or the entityRef ("proposal:<id>") of a pending create_${entity} proposal: this proposal then applies once that one is approved.`,
    );

const entityRefOf = ({ id, status, change }: RosterProposal) =>
  status === "pending" && isReferenceable(change.kind) ? proposalRef(id) : undefined;

export const proposed = (proposal: RosterProposal, sourceUrl: string | undefined) => ({
  entityId: proposal.id,
  result: {
    change: proposal.change,
    entityRef: entityRefOf(proposal),
    kind: proposal.change.kind,
    note: REVIEW_NOTE,
    proposalId: proposal.id,
    reviewUrl: adminRosterProposalsUrl(),
    status: proposal.status,
  },
  sourceUrl,
});

export const proposer =
  (proposals: Pick<RosterProposalService, "propose">) =>
  async (change: ProposedChange, sourceUrl: string | undefined, userId: string) =>
    proposed(await proposals.propose(change, sourceUrl ?? "", userId), sourceUrl);

export const requirePermission = (user: McpUser, permission: StaffPermission) => {
  if (!roleHasPermission(user.role, permission)) {
    throw new ForbiddenError(
      `You need the ${permission} permission. Ask an admin to update your staff role.`,
    );
  }
};

export const requireChangePermission = (user: McpUser, change: Pick<RosterChange, "kind">) => {
  requirePermission(user, requiredPermission(change));
};
