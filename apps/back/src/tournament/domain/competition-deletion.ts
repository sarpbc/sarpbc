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

/** The rows one deletion removes: a stage, and its event when it was the last stage, or a whole event. */
export interface DeletionPlan {
  name: string;
  eventId: string;
  stages: DeletionStage[];
  removesEvent: boolean;
  /** The PandaScore ids the sync must not import again, with the name staff knew them by. */
  exclusions: (PandascoreExclusionRef & { name: string })[];
}

const stageExclusions = (stages: readonly DeletionStage[]) =>
  stages.flatMap(({ name, pandascoreId }) =>
    pandascoreId === null ? [] : [{ kind: "tournament" as const, name, pandascoreId }],
  );

/** The event goes with its last stage; its serie stays importable so its other stages can return. */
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

/** start.gg tournaments are not redistributed, so the MCP cannot propose deleting them. */
export const assertDeletionProposable = (plan: DeletionPlan) => {
  if (plan.stages.some(({ source }) => !isRedistributable(source))) {
    throw new InvalidInputError("Deleting start.gg stages or events cannot be proposed");
  }
};
