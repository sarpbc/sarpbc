import type { RosterProposal, RosterProposalList } from "@sarpbc/types";

export const getPendingRosterProposals = async () =>
  await apiFetch<RosterProposalList>("/roster-proposals", {
    query: { status: "pending" },
  });

export const reviewRosterProposal = async (id: string, action: "approve" | "reject") =>
  await unwrap(
    apiFetch<{ proposal: RosterProposal }>(`/roster-proposals/${id}/${action}`, {
      method: "POST",
    }),
    "proposal",
  );
