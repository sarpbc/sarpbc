import { describe, expect, it } from "vitest";
import { PageAnnouncerService } from "./page-announcer.service";
import type { ContractPageRow, TouchedMatchRow, TouchedStageRow } from "./ports";

const NOW = new Date("2027-01-10T12:02:00.000Z");

const stage = (overrides: Partial<TouchedStageRow> = {}) =>
  ({
    beginAt: new Date("2027-01-08T10:00:00.000Z"),
    endAt: null,
    eventSlug: "rlcs-2027",
    hasMatches: true,
    id: "stage-1",
    name: "Major 1",
    slug: "major-1",
    ...overrides,
  }) satisfies TouchedStageRow;

const match = (overrides: Partial<TouchedMatchRow> = {}) =>
  ({
    beginAt: new Date("2027-01-10T11:00:00.000Z"),
    id: "match-1",
    name: "Grand Final",
    participants: [{ team: { name: "Vitality" } }, { team: { name: "Karmine Corp" } }],
    publicId: 42,
    scores: [],
    status: "not_started",
    teamSlugs: ["vitality", "karmine-corp"],
    tournament: { event: { slug: "rlcs-2027" }, slug: "major-1" },
    winnerId: null,
    ...overrides,
  }) satisfies TouchedMatchRow;

const contract = (overrides: Partial<ContractPageRow> = {}) =>
  ({
    endDate: null,
    id: "contract-1",
    playerSlug: "zen",
    role: "active",
    startDate: new Date("2026-10-24T00:00:00.000Z"),
    teamSlug: "gentle-mates",
    ...overrides,
  }) satisfies ContractPageRow;

const MATCH_PATH = "/matches/42/karmine-corp-vs-vitality-rlcs-2027-major-1";

const announcerOver = (rows: {
  stages?: TouchedStageRow[];
  matches?: TouchedMatchRow[];
  contracts?: ContractPageRow[];
}) => {
  const signatures = new Map<string, string>();
  const submissions: string[][] = [];
  const windows: Date[] = [];
  const state = { accepted: true, rows };

  const service = new PageAnnouncerService(
    {
      contracts: async () => state.rows.contracts ?? [],
      touchedMatches: async (since) => {
        windows.push(since);

        return state.rows.matches ?? [];
      },
      touchedStages: async () => state.rows.stages ?? [],
    },
    {
      read: async (subjects) => subjects.map((subject) => signatures.get(subject) ?? null),
      write: async (written) => {
        for (const [subject, signature] of written) {
          signatures.set(subject, signature);
        }
      },
    },
    {
      submit: async (paths) => {
        submissions.push([...paths]);

        return state.accepted;
      },
    },
  );

  return { service, signatures, state, submissions, windows };
};

describe(PageAnnouncerService, () => {
  it("announces a scheduled match with its stage, event and team pages in one submission", async () => {
    const { service, submissions, windows } = announcerOver({ matches: [match()] });

    await service.run(NOW);

    expect(windows).toStrictEqual([new Date("2027-01-10T11:02:00.000Z")]);
    expect(submissions).toStrictEqual([
      [
        MATCH_PATH,
        "/tournaments/rlcs-2027",
        "/tournaments/rlcs-2027/major-1",
        "/team/vitality",
        "/team/karmine-corp",
      ],
    ]);
  });

  it("sends nothing when a sync rewrites rows without changing them", async () => {
    const { service, submissions } = announcerOver({
      contracts: [contract()],
      matches: [match()],
      stages: [stage()],
    });

    await service.run(NOW);
    await service.run(new Date(NOW.getTime() + 5 * 60 * 1000));

    expect(submissions).toHaveLength(1);
  });

  it("merges the pages of every change into one deduplicated submission", async () => {
    const { service, submissions } = announcerOver({
      matches: [match(), match({ id: "match-2", name: "Semifinal 1", publicId: 41 })],
      stages: [stage()],
    });

    await service.run(NOW);

    expect(submissions).toStrictEqual([
      [
        "/tournaments/rlcs-2027",
        "/tournaments/rlcs-2027/major-1",
        MATCH_PATH,
        "/team/vitality",
        "/team/karmine-corp",
        "/matches/41/karmine-corp-vs-vitality-rlcs-2027-major-1",
      ],
    ]);
  });

  it("announces a match again when it starts and when it ends, not on each game won", async () => {
    const { service, state, submissions } = announcerOver({ matches: [match()] });
    await service.run(NOW);

    state.rows = { matches: [match({ scores: [1, 0], status: "running" })] };
    await service.run(NOW);
    state.rows = { matches: [match({ scores: [3, 1], status: "running" })] };
    await service.run(NOW);

    state.rows = {
      matches: [match({ scores: [4, 1], status: "finished", winnerId: "participant-1" })],
    };

    await service.run(NOW);

    expect(submissions).toHaveLength(3);
  });

  it("announces a corrected final score", async () => {
    const finished = { status: "finished", winnerId: "participant-1" };

    const { service, state, submissions } = announcerOver({
      matches: [match({ ...finished, scores: [4, 1] })],
    });

    await service.run(NOW);
    state.rows = { matches: [match({ ...finished, scores: [4, 2] })] };
    await service.run(NOW);

    expect(submissions).toHaveLength(2);
  });

  it("leaves out the matches the sitemap does not list", async () => {
    const { service, submissions } = announcerOver({
      matches: [
        match({ status: "canceled" }),
        match({ id: "match-2", participants: [{ team: { name: "Vitality" } }] }),
        match({
          id: "match-3",
          participants: [{ team: { name: "Vitality" } }, { team: { name: "TBD" } }],
        }),
      ],
    });

    await service.run(NOW);

    expect(submissions).toStrictEqual([]);
  });

  it("announces a stage without matches by its event page only, then its own page", async () => {
    const { service, state, submissions } = announcerOver({
      stages: [stage({ hasMatches: false })],
    });

    await service.run(NOW);
    state.rows = { stages: [stage()] };
    await service.run(NOW);

    expect(submissions).toStrictEqual([
      ["/tournaments/rlcs-2027"],
      ["/tournaments/rlcs-2027", "/tournaments/rlcs-2027/major-1"],
    ]);
  });

  it("announces a transfer on the player, team, roster and transfers pages", async () => {
    const { service, submissions } = announcerOver({ contracts: [contract()] });

    await service.run(NOW);

    expect(submissions).toStrictEqual([
      ["/player/zen", "/team/gentle-mates", "/team/gentle-mates/roster", "/transfers"],
    ]);
  });

  it("adds the staff page of a coach", async () => {
    const { service, submissions } = announcerOver({
      contracts: [contract({ playerSlug: "ferra", role: "coach" })],
    });

    await service.run(NOW);

    expect(submissions[0]).toContain("/staff/ferra");
  });

  it("announces a departure only on the old team, and a dated one again on its day", async () => {
    const kept = contract({ id: "contract-2", playerSlug: "atow", teamSlug: "vitality" });
    const leaving = new Date("2027-01-12T00:00:00.000Z");
    const { service, state, submissions } = announcerOver({ contracts: [contract(), kept] });
    await service.run(NOW);

    state.rows = { contracts: [contract({ endDate: leaving }), kept] };
    await service.run(NOW);
    await service.run(new Date("2027-01-11T12:02:00.000Z"));
    await service.run(new Date("2027-01-12T00:02:00.000Z"));

    const departure = [
      "/player/zen",
      "/team/gentle-mates",
      "/team/gentle-mates/roster",
      "/transfers",
    ];

    expect(submissions.slice(1)).toStrictEqual([departure, departure]);
  });

  it("retries on the next run after a refused or failed submission", async () => {
    const { service, signatures, state, submissions } = announcerOver({ matches: [match()] });
    state.accepted = false;

    await service.run(NOW);
    expect(signatures.size).toBe(0);

    state.accepted = true;
    await service.run(NOW);
    await service.run(NOW);

    expect(submissions).toHaveLength(2);
  });
});
