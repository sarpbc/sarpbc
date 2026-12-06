import type { EntityManager } from "@mikro-orm/postgresql";
import { ROSTER_PROPOSAL_STATUSES } from "@sarpbc/types";
import { z } from "zod";
import type { PandascoreLinkProposals } from "../../tournament/application/ports";
import { RosterProposal } from "../domain/roster-proposal";
import { rosterProposalStore } from "./persistence/roster-proposal.store";

const statusRows = z.array(z.object({ status: z.enum(ROSTER_PROPOSAL_STATUSES) }));

/** Runs inside the caller's transaction: the sync proposes a link without an author. */
export const pandascoreLinkProposals = (em: EntityManager) =>
  ({
    propose: async (change) => {
      const proposal = Object.assign(new RosterProposal(), {
        change: { kind: "link_pandascore", ...change },
        proposedById: null,
        sourceUrl: "",
      });

      await rosterProposalStore(em, true).save(proposal);
    },
    status: async (pandascoreId) => {
      const rows = statusRows.parse(
        await em.execute(
          `select "status" from "roster_proposal"
          where "change"->>'kind' = 'link_pandascore' and "change"->>'pandascoreId' = ?`,
          [String(pandascoreId)],
        ),
      );

      if (rows.some(({ status }) => status === "pending")) {
        return "pending";
      }

      return rows.some(({ status }) => status === "rejected") ? "rejected" : null;
    },
  }) satisfies PandascoreLinkProposals;
