import { describe, expect, it } from "vitest";
import {
  MAX_ANALYSIS_ATTEMPTS,
  afterFailure,
  pairAnalysedPlayers,
  replayFileKey,
} from "./replay-analysis";

const now = new Date("2026-12-10T12:00:00.000Z");

describe(afterFailure, () => {
  it("retries a retryable failure later after each attempt", () => {
    expect(afterFailure(1, true, now)).toStrictEqual({
      availableAt: new Date("2026-12-10T12:05:00.000Z"),
      status: "queued",
    });
    expect(afterFailure(3, true, now)).toStrictEqual({
      availableAt: new Date("2026-12-10T12:20:00.000Z"),
      status: "queued",
    });
  });

  it("gives up on a permanent failure or the last attempt", () => {
    expect(afterFailure(1, false, now)).toStrictEqual({ status: "failed" });
    expect(afterFailure(MAX_ANALYSIS_ATTEMPTS, true, now)).toStrictEqual({ status: "failed" });
  });
});

describe(pairAnalysedPlayers, () => {
  const rows = [
    { id: "r1", name: "zen", platformId: "76561198000000001" },
    { id: "r2", name: "M0nkey M00n", platformId: null },
    { id: "r3", name: "Vatira", platformId: null },
    { id: "r4", name: "ghost", platformId: null },
  ];

  it("pairs by platform id, then exact name, then normalized name", () => {
    const parsed = [
      { name: "zen renamed", platformId: "76561198000000001" },
      { name: "Vatira", platformId: "epic-1" },
      { name: "m0nkey m00n", platformId: "epic-2" },
      { name: "stranger", platformId: "epic-3" },
    ];

    const pairs = pairAnalysedPlayers(rows, parsed);

    expect(Object.fromEntries([...pairs].map(([row, player]) => [row, player.name]))).toStrictEqual(
      { r1: "zen renamed", r2: "m0nkey m00n", r3: "Vatira" },
    );
  });

  it("never pairs one parsed player with two rows", () => {
    const pairs = pairAnalysedPlayers(
      [
        { id: "a", name: "twin", platformId: null },
        { id: "b", name: "twin", platformId: null },
      ],
      [{ name: "twin", platformId: null }],
    );

    expect([...pairs.keys()]).toStrictEqual(["a"]);
  });
});

describe(replayFileKey, () => {
  it("keeps replay files under their own prefix", () => {
    expect(replayFileKey("abc-123")).toBe("replays/abc-123.replay");
  });
});
