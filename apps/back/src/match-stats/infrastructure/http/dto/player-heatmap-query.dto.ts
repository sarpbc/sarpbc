import { z } from "zod";
import type { PlayerHeatmapRequest } from "../../../application/heatmap.service";
import { StatsFilterDto } from "./stats-filter.dto";

const toRequest = ({
  event,
  stage,
  ...filter
}: z.infer<typeof StatsFilterDto> & { event?: string; stage?: string }) => {
  if (stage !== undefined) {
    return { id: stage, kind: "stage" } satisfies PlayerHeatmapRequest;
  }

  if (event !== undefined) {
    return { id: event, kind: "event" } satisfies PlayerHeatmapRequest;
  }

  return { filter, kind: "career" } satisfies PlayerHeatmapRequest;
};

export const PlayerHeatmapQueryDto = StatsFilterDto.extend({
  event: z.uuid().optional(),
  stage: z.uuid().optional(),
})
  .refine(({ event, stage }) => event === undefined || stage === undefined, {
    message: "Pass an event or a stage, not both.",
  })
  .transform(toRequest);

export type PlayerHeatmapQueryInput = z.infer<typeof PlayerHeatmapQueryDto>;
