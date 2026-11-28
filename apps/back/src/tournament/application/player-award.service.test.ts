import type { PlayerAwardType } from "@sarpbc/types";
import { describe, expect, it } from "vitest";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { PlayerAwardService } from "./player-award.service";
import type { AwardTransaction } from "./ports";

const SOURCE = "https://rlesports.com/news/mvp";

interface StoredAward {
  id: string;
  awardType: PlayerAwardType;
  participantId: string;
  playerId: string;
  tournamentId: string;
  sourceUrl: string | null;
}

const setup = (source: "manual" | "startgg" = "manual") => {
  let awards: StoredAward[] = [];
  let next = 0;

  const toItem = (award: StoredAward) => ({
    awardType: award.awardType,
    id: award.id,
    participant: { id: award.participantId },
    player: { id: award.playerId, name: award.playerId, slug: award.playerId },
    sourceUrl: award.sourceUrl,
  });

  const writer = {
    context: async (
      tournamentId: string,
      participant: { participantId: string } | { teamId: string },
      playerId: string,
    ) => {
      const onTeam =
        "teamId" in participant
          ? participant.teamId === "kc"
          : participant.participantId === "part-kc";

      return {
        participant: onTeam
          ? { id: "part-kc", name: "Karmine Corp", playerIds: ["zen", "vatira"] }
          : null,
        player: playerId === "nobody" ? null : { id: playerId, name: playerId, slug: playerId },
        tournament: tournamentId === "cup" ? { id: "cup", name: "Fake Cup", source } : null,
      };
    },
    create: async (input: Omit<StoredAward, "id">) => {
      next += 1;
      const award = { ...input, id: `award-${next}` };
      awards.push(award);

      return toItem(award);
    },
    remove: async () => false,
    removeType: async (tournamentId: string, awardType: PlayerAwardType) => {
      awards = awards.filter(
        (award) => award.tournamentId !== tournamentId || award.awardType !== awardType,
      );
    },
    setSource: async (id: string, sourceUrl: string | null) => {
      const award = awards.find((candidate) => candidate.id === id);

      if (!award) {
        return null;
      }

      award.sourceUrl = sourceUrl;

      return toItem(award);
    },
  };

  const transaction: AwardTransaction = { run: async (work) => await work({ awards: writer }) };

  const service = new PlayerAwardService(
    { byPlayer: async () => null, byTournament: async () => null },
    transaction,
  );

  return { awards: () => awards, service };
};

describe("PlayerAwardService by team", () => {
  it("resolves the participant from the team and creates the award with its source", async () => {
    const { awards, service } = setup();

    await expect(service.createForTeam("cup", "kc", "zen", "mvp", SOURCE)).resolves.toMatchObject({
      id: "award-1",
      sourceUrl: SOURCE,
    });

    expect(awards()).toStrictEqual([
      {
        awardType: "mvp",
        id: "award-1",
        participantId: "part-kc",
        playerId: "zen",
        sourceUrl: SOURCE,
        tournamentId: "cup",
      },
    ]);
  });

  it("refuses an unknown tournament, a team outside the tournament and a player off its roster", async () => {
    const { service } = setup();

    await expect(service.requireProposable("nope", "kc", "zen")).rejects.toThrow(NotFoundError);
    await expect(service.requireProposable("cup", "other", "zen")).rejects.toThrow(NotFoundError);
    await expect(service.requireProposable("cup", "kc", "nobody")).rejects.toThrow(NotFoundError);
    await expect(service.requireProposable("cup", "kc", "bench")).rejects.toThrow(
      InvalidInputError,
    );
  });

  it("refuses start.gg tournaments", async () => {
    const { awards, service } = setup("startgg");

    await expect(service.requireProposable("cup", "kc", "zen")).rejects.toThrow(
      "Awards of start.gg tournaments cannot be proposed",
    );
    await expect(
      service.createForTeam("cup", "kc", "zen", "grand_finals_mvp", SOURCE),
    ).rejects.toThrow("Awards of start.gg tournaments cannot be proposed");
    expect(awards()).toStrictEqual([]);
  });

  it("replaces the stage's award of the same type and keeps the other types", async () => {
    const { awards, service } = setup();
    await service.createForTeam("cup", "kc", "zen", "mvp", SOURCE);
    await service.createForTeam("cup", "kc", "zen", "defensive_mvp", SOURCE);

    await service.createForTeam("cup", "kc", "vatira", "mvp", "https://example.org/correction");

    expect(
      awards().map(({ awardType, playerId, sourceUrl }) => ({ awardType, playerId, sourceUrl })),
    ).toStrictEqual([
      { awardType: "defensive_mvp", playerId: "zen", sourceUrl: SOURCE },
      { awardType: "mvp", playerId: "vatira", sourceUrl: "https://example.org/correction" },
    ]);
  });
});

describe("PlayerAwardService.setSource", () => {
  it("replaces or clears only the source", async () => {
    const { awards, service } = setup();
    await service.createForTeam("cup", "kc", "zen", "mvp", SOURCE);

    await expect(
      service.setSource("award-1", " https://example.org/official "),
    ).resolves.toMatchObject({ awardType: "mvp", sourceUrl: "https://example.org/official" });
    await service.setSource("award-1", null);

    expect(awards()).toMatchObject([{ playerId: "zen", sourceUrl: null }]);
  });

  it("refuses a refused source and an unknown award", async () => {
    const { service } = setup();
    await service.createForTeam("cup", "kc", "zen", "mvp", SOURCE);

    await expect(service.setSource("award-1", "https://blast.tv/rl/news")).rejects.toThrow(
      InvalidInputError,
    );
    await expect(service.setSource("missing", SOURCE)).rejects.toThrow(NotFoundError);
  });
});
