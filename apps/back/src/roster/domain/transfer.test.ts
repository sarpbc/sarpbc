import { describe, expect, it } from "vitest";
import { Contract } from "./contract";
import { Player } from "./player";
import { Team } from "./team";
import { deriveTransfers } from "./transfer";

describe(deriveTransfers, () => {
  const vitality = Object.assign(new Team(), { id: "vitality", name: "Vitality" });
  const kc = Object.assign(new Team(), { id: "kc", name: "Karmine Corp" });
  const zen = Object.assign(new Player(), { id: "zen", name: "zen" });
  const today = new Date("2026-10-30");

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
      joinSourceUrl: `https://x.com/${id}/join`,
      leaveSourceUrl: endDate === null ? null : `https://x.com/${id}/leave`,
      player: zen,
      role,
      startDate: new Date(startDate),
      team,
    });

  const summary = (contracts: Contract[], until = today) =>
    deriveTransfers(contracts, until).map(({ type, date, contract: moved }) => [
      type,
      date.toISOString().slice(0, 10),
      moved.team.id,
    ]);

  it("turns a same-day move between teams into one arrival from the previous team", () => {
    const contracts = [
      contract("v", vitality, "2022-01-10", "2025-06-01"),
      contract("k", kc, "2025-06-01", null),
    ];

    expect(summary(contracts)).toStrictEqual([
      ["arrival", "2025-06-01", "kc"],
      ["arrival", "2022-01-10", "vitality"],
    ]);

    const [move, debut] = deriveTransfers(contracts, today);
    expect(move?.previous?.id).toBe("v");
    expect(debut?.previous).toBeNull();
  });

  it("keeps a departure when the player joins no team that day", () => {
    expect(
      summary([
        contract("v", vitality, "2022-01-10", "2025-06-01"),
        contract("k", kc, "2025-07-01", null),
      ]),
    ).toStrictEqual([
      ["arrival", "2025-07-01", "kc"],
      ["departure", "2025-06-01", "vitality"],
      ["arrival", "2022-01-10", "vitality"],
    ]);
  });

  it("reports benching and loans by the role of the contract that starts", () => {
    expect(
      summary([
        contract("starter", kc, "2024-01-01", "2025-03-01"),
        contract("bench", kc, "2025-03-01", "2025-08-01", "benched"),
        contract("loan", vitality, "2025-04-01", "2025-07-01", "loaned"),
      ]),
    ).toStrictEqual([
      ["departure", "2025-08-01", "kc"],
      ["departure", "2025-07-01", "vitality"],
      ["loan", "2025-04-01", "vitality"],
      ["benched", "2025-03-01", "kc"],
      ["arrival", "2024-01-01", "kc"],
    ]);
  });

  it("treats a return from the bench as an arrival without a departure", () => {
    expect(
      summary([
        contract("bench", kc, "2025-01-01", "2025-05-01", "benched"),
        contract("starter", kc, "2025-05-01", null),
      ]),
    ).toStrictEqual([
      ["arrival", "2025-05-01", "kc"],
      ["benched", "2025-01-01", "kc"],
    ]);
  });

  it("reports a staff contract start as a staff move and its end as a departure", () => {
    expect(
      summary([
        contract("player", kc, "2023-01-01", "2025-09-01"),
        contract("coach", kc, "2025-09-01", "2026-06-01", "coach"),
        contract("analyst", vitality, "2026-07-01", null, "analyst"),
      ]),
    ).toStrictEqual([
      ["staff", "2026-07-01", "vitality"],
      ["departure", "2026-06-01", "kc"],
      ["staff", "2025-09-01", "kc"],
      ["arrival", "2023-01-01", "kc"],
    ]);
  });

  it("keeps the source of each end of a contract", () => {
    const [departure, arrival] = deriveTransfers(
      [contract("v", vitality, "2022-01-10", "2025-06-01")],
      today,
    );

    expect(departure).toMatchObject({ id: "v:leave", sourceUrl: "https://x.com/v/leave" });
    expect(arrival).toMatchObject({ id: "v:join", sourceUrl: "https://x.com/v/join" });
  });

  it("leaves out movements dated after the reference day", () => {
    expect(summary([contract("k", kc, "2026-11-15", null)])).toStrictEqual([]);
    expect(summary([contract("v", vitality, "2026-01-01", "2026-12-01")])).toStrictEqual([
      ["arrival", "2026-01-01", "vitality"],
    ]);
  });
});
