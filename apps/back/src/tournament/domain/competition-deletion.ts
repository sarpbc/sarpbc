import type { DataSource } from "@sarpbc/types";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { isRedistributable } from "../../common/domain/data-source";
import type { PandascoreExclusionRef } from "./pandascore-exclusion";

export interface DeletionStage {
  id: string;
  name: string;
  source: DataSource;
  pandascoreId: number | null;
}

export interface DeletionEvent {
  id: string;
  name: string;
  pandascoreSerieId: number | null;
  stages: DeletionStage[];
}

export interface DeletionPlan {
  name: string;
  eventId: string;
  stages: DeletionStage[];
  removesEvent: boolean;
  exclusions: (PandascoreExclusionRef & { name: string })[];
}

const stageExclusions = (stages: readonly DeletionStage[]) =>
  stages.flatMap(({ name, pandascoreId }) =>
    pandascoreId === null ? [] : [{ kind: "tournament" as const, name, pandascoreId }],
  );

export const stageDeletionPlan = (event: DeletionEvent, stageId: string) => {
  const stages = event.stages.filter(({ id }) => id === stageId);

  return {
    eventId: event.id,
    exclusions: stageExclusions(stages),
    name: stages[0]?.name ?? "",
    removesEvent: event.stages.length === stages.length,
    stages,
  } satisfies DeletionPlan;
};

export const eventDeletionPlan = (event: DeletionEvent) =>
  ({
    eventId: event.id,
    exclusions: [
      ...(event.pandascoreSerieId === null
        ? []
        : [{ kind: "serie" as const, name: event.name, pandascoreId: event.pandascoreSerieId }]),
      ...stageExclusions(event.stages),
    ],
    name: event.name,
    removesEvent: true,
    stages: event.stages,
  }) satisfies DeletionPlan;

export const assertDeletionProposable = (plan: DeletionPlan) => {
  if (plan.stages.some(({ source }) => !isRedistributable(source))) {
    throw new InvalidInputError("Deleting start.gg stages or events cannot be proposed");
  }
};
