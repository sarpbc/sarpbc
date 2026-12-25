import { describe, expect, it } from "vitest";
import { Contract } from "../domain/contract";
import { Player } from "../domain/player";
import { Team } from "../domain/team";
import type { ContractMovementFilter, ContractQueries } from "./ports";
import { TransferService } from "./transfer.service";

describe(TransferService, () => {
  const kc = Object.assign(new Team(), { id: "kc", name: "Karmine Corp" });
  const vitality = Object.assign(new Team(), { id: "vitality", name: "Vitality" });
  const zen = Object.assign(new Player(), { id: "zen", name: "zen" });
  const now = new Date("2026-10-30");

  const contract = (
    id: string,
    team: Team,
    startDate: string,
    endDate: string | null,
    role = "active",
  ) =>
    Object.assign(new Contract(), {
      endDate: endDate === null ? null : new Date(endDate),
      id,
      player: zen,
      role,
      startDate: new Date(startDate),
      team,
    });

  const career = [
    contract("v", vitality, "2022-01-10", "2025-06-01"),
    contract("k", kc, "2025-06-01", "2026-03-01"),
    contract("kb", kc, "2026-03-01", null, "benched"),
  ];

  const findMovements = async ({ teamId }: ContractMovementFilter = {}) =>
    teamId === undefined ? career : career.filter(({ team }) => team.id === teamId);

  const fixture = () => {
    const contracts: ContractQueries = {
      findByIds: async (ids) => career.filter(({ id }) => ids.includes(id)),
      findByPlayer: async () => [],
      findByTeam: async () => [],
      findFormerPlayersByTeam: async () => [],
      findMovements,
      findMovementsOnDay: async () => career,
      findOutlines: async () =>
        career.map(({ player, team, ...outline }) => ({
          ...outline,
          player: { id: player.id },
          team: { id: team.id },
        })),
      findPastContractsByPlayer: async () => [],
    };

    const service = new TransferService(contracts);

    return { service };
  };

  it("filters by movement type and paginates the newest movements first", async () => {
    const { service } = fixture();

    const [page, count] = await service.findAndCount({ limit: 2, offset: 1 }, now);
    expect(count).toBe(3);
    expect(page.map(({ id }) => id)).toStrictEqual(["k:join", "v:join"]);

    const [departures] = await service.findAndCount(
      { limit: 25, offset: 0, type: "departure" },
      now,
    );

    expect(departures).toStrictEqual([]);
  });

  it("keeps only the movements of contracts with the requested roles", async () => {
    const { service } = fixture();

    const [transfers, count] = await service.findAndCount(
      { limit: 25, offset: 0, roles: ["active", "coach"] },
      now,
    );

    expect(count).toBe(2);
    expect(transfers.map(({ id }) => id)).toStrictEqual(["k:join", "v:join"]);
  });

  it("lists a team's move out with its destination, from the players' whole careers", async () => {
    const { service } = fixture();

    const [transfers] = await service.findAndCount(
      { limit: 25, offset: 0, teamId: "vitality" },
      now,
    );

    expect(transfers.map(({ id, previous }) => [id, previous?.id ?? null])).toStrictEqual([
      ["k:join", "v"],
      ["v:join", null],
    ]);
  });

  it("drops edge movements of loaded contracts that fall outside the period", async () => {
    const { service } = fixture();

    const [transfers, count] = await service.findAndCount(
      { from: new Date("2026-01-01"), limit: 25, offset: 0, to: new Date("2026-12-31") },
      now,
    );

    expect(count).toBe(1);
    expect(transfers[0]).toMatchObject({ id: "kb:join", type: "benched" });
  });

  it("keeps the derived movements of a month and day, without same-team renewals", async () => {
    const { service } = fixture();

    const june = await service.onDay(6, 1, now);
    expect(june.map(({ id, previous }) => [id, previous?.id])).toStrictEqual([["k:join", "v"]]);

    const march = await service.onDay(3, 1, now);
    expect(march.map(({ id, type }) => [id, type])).toStrictEqual([["kb:join", "benched"]]);

    await expect(service.onDay(1, 10, new Date("2021-12-31"))).resolves.toStrictEqual([]);
  });
});
