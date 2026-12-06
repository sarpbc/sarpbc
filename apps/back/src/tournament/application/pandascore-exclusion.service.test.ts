import { describe, expect, it } from "vitest";
import { competitionScope, exclusionWriter } from "../../../test/competition-doubles";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { PandascoreExclusionRef } from "../domain/pandascore-exclusion";
import { PandascoreExclusionService } from "./pandascore-exclusion.service";

const setup = () => {
  const excluded = new Set(["tournament:42"]);

  const remove = async ({ kind, pandascoreId }: PandascoreExclusionRef) =>
    excluded.delete(`${kind}:${pandascoreId}`);

  const service = new PandascoreExclusionService(
    { list: async () => [] },
    {
      run: async (work) =>
        await work(competitionScope({ exclusions: exclusionWriter({ remove }) })),
    },
  );

  return { excluded, service };
};

describe(PandascoreExclusionService, () => {
  it("lifts an exclusion so the sync may import the tournament again", async () => {
    const { excluded, service } = setup();

    await service.lift({ kind: "tournament", pandascoreId: 42 });

    expect(excluded.size).toBe(0);
  });

  it("reports an id that is not excluded", async () => {
    const { service } = setup();

    await expect(service.lift({ kind: "serie", pandascoreId: 42 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
