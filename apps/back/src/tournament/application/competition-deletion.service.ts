import type { CompetitionDeletionPreview } from "@sarpbc/types";
import { mapSequentially } from "../../common/application/sequentially";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import {
  assertDeletionProposable,
  eventDeletionPlan,
  stageDeletionPlan,
} from "../domain/competition-deletion";
import type { DeletionPlan } from "../domain/competition-deletion";
import type { CompetitionAfterCommit } from "./after-commit";
import type {
  CompetitionDeletionQueries,
  CompetitionTransaction,
  CompetitionWriteScope,
} from "./ports";

export interface CompetitionDeletionTarget {
  kind: "tournament" | "event";
  id: string;
}

export interface CompetitionDeletion {
  eventId: string;
  removedEvent: boolean;
}

type PlanReads = Pick<CompetitionDeletionQueries, "event" | "eventOfStage">;

const planFor = async (reads: PlanReads, { kind, id }: CompetitionDeletionTarget) => {
  switch (kind) {
    case "tournament": {
      const event = await reads.eventOfStage(id);

      if (!event) {
        throw new NotFoundError(`Tournament with id "${id}" was not found.`);
      }

      return stageDeletionPlan(event, id);
    }

    case "event": {
      const event = await reads.event(id);

      if (!event) {
        throw new NotFoundError(`Event "${id}" was not found.`);
      }

      return eventDeletionPlan(event);
    }

    default: {
      const exhaustive: never = kind;

      throw new Error(`Unhandled deletion target: ${String(exhaustive)}`);
    }
  }
};

const removePlan = async (
  { deletions, comments, events, exclusions }: CompetitionWriteScope,
  plan: DeletionPlan,
  excludedById: string | null,
  recordsExclusions: boolean,
) => {
  const stageIds = plan.stages.map(({ id }) => id);
  const matchIds = await deletions.matchIds(stageIds);

  // WARNING: a comment loses its match link once the match is gone, so comments go first.
  await mapSequentially(matchIds, async (matchId) => {
    await comments.deleteForMatch(matchId);
  });
  await deletions.removeBracketLinks(matchIds);
  await deletions.removeMatchResults(matchIds);
  await deletions.removePicks(matchIds);
  await deletions.removeMatches(matchIds);
  await deletions.removeAwards(stageIds);
  await deletions.removePrizes(stageIds);
  await deletions.removeParticipants(stageIds);
  await deletions.removeStages(stageIds);

  if (plan.removesEvent) {
    await events.remove(plan.eventId);
  }

  if (recordsExclusions) {
    await mapSequentially(plan.exclusions, async (exclusion) => {
      await exclusions.add({ ...exclusion, excludedById });
    });
  }

  return stageIds;
};

/**
 * Deletes a stage or an event with everything recorded for it in one competition transaction.
 * Players, teams, contracts, leagues and platform links are shared and stay.
 */
export class CompetitionDeletionService {
  constructor(
    private readonly reads: CompetitionDeletionQueries,
    private readonly transaction: CompetitionTransaction,
    private readonly afterCommit: CompetitionAfterCommit,
  ) {}
  async preview(target: CompetitionDeletionTarget) {
    return await this.previewOf(await planFor(this.reads, target));
  }
  /** The counts a proposal shows; start.gg stages and events are refused. */
  async requireProposable(target: CompetitionDeletionTarget) {
    const plan = await planFor(this.reads, target);
    assertDeletionProposable(plan);
    const { summary } = await this.previewOf(plan);

    return summary;
  }
  /** A PandaScore stage or serie deleted here is excluded from the sync until staff lift it. */
  async delete(target: CompetitionDeletionTarget, excludedById: string | null) {
    return await this.run(target, excludedById, true);
  }
  /** Removes a stage duplicating another one without excluding its PandaScore id from the sync. */
  async deleteStageWithoutExclusion(id: string) {
    return await this.run({ id, kind: "tournament" }, null, false);
  }
  private async previewOf(plan: DeletionPlan) {
    return {
      excludedFromSync: plan.exclusions.length > 0,
      name: plan.name,
      summary: await this.reads.summary({
        eventId: plan.removesEvent ? plan.eventId : null,
        stageIds: plan.stages.map(({ id }) => id),
      }),
    } satisfies CompetitionDeletionPreview;
  }
  private async run(
    target: CompetitionDeletionTarget,
    excludedById: string | null,
    recordsExclusions: boolean,
  ) {
    const { stageIds, deletion } = await this.transaction.run(async (scope) => {
      const plan = await planFor(scope.deletions, target);

      return {
        deletion: {
          eventId: plan.eventId,
          removedEvent: plan.removesEvent,
        } satisfies CompetitionDeletion,
        stageIds: await removePlan(scope, plan, excludedById, recordsExclusions),
      };
    });

    await this.afterCommit.settle({ tournamentIds: stageIds });

    return deletion;
  }
}
