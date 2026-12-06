import type { RosterChange, RosterProposalStatus } from "@sarpbc/types";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

export class RosterProposal {
  id = "";
  change!: RosterChange;
  sourceUrl = "";
  status: RosterProposalStatus = "pending";
  /** Null when the PandaScore sync proposed it. */
  proposedById: string | null = null;
  reviewedById: string | null = null;
  reviewedAt: Date | null = null;
  entityId: string | null = null;
  createdAt = new Date();

  approve(reviewerId: string, at: Date) {
    this.review(reviewerId, at);
    this.status = "applied";
  }

  reject(reviewerId: string, at: Date) {
    this.review(reviewerId, at);
    this.status = "rejected";
  }

  private review(reviewerId: string, at: Date) {
    if (this.status !== "pending") {
      throw new InvalidInputError(`This proposal was already ${this.status}`);
    }

    this.reviewedById = reviewerId;
    this.reviewedAt = at;
  }
}
