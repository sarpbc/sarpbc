import { MikroORM } from "@mikro-orm/postgresql";
import { describe, expect, it } from "vitest";
import { mikroOrmEntities } from "../../../mikro-orm.entities";
import { Player, Team } from "../../../roster/infrastructure/roster-persistence";
import { toMatch, toMatchSlug, toParticipant, toTournament } from "./competition.mapper";
import { BracketLink } from "./bracket-link.entity";
import { Match } from "./match.entity";
import { Tournament } from "./tournament.entity";
import { TournamentEvent } from "./tournament-event.entity";
import { TournamentParticipant } from "./tournament-participant.entity";

const orm = new MikroORM({
  allowGlobalContext: true,
  dbName: "competition-mapper-test",
  entities: mikroOrmEntities,
});

const em = orm.em.fork();

const stage = () => {
  const event = Object.assign(new TournamentEvent(), {
    name: "Slash",
    slug: "coupe-de-france-slash-2025",
  });

  return Object.assign(new Tournament(), { event, name: "Playoffs", slug: "playoffs" });
};

const entry = (tournament: Tournament, teamId: string) => {
  const team = Object.assign(new Team(), { id: teamId, name: teamId });
  const participant = Object.assign(new TournamentParticipant(), { team, tournament });
  tournament.participants.add(participant);

  return participant;
};

describe(toTournament, () => {
  it("maps a won stage with its winner and participants", () => {
    const tournament = stage();
    const winner = entry(tournament, "gentle-mates");
    entry(tournament, "next2nu");
    tournament.winner = winner;

    const mapped = toTournament(tournament);

    expect(mapped.winner?.team?.id).toBe("gentle-mates");
    expect(mapped.participants.map((p) => p.team?.id)).toStrictEqual(["gentle-mates", "next2nu"]);
  });

  it("maps a stage whose winner was loaded without its relations", () => {
    const tournament = stage();
    tournament.winner = em.getReference(TournamentParticipant, "unloaded-winner");

    const mapped = toTournament(tournament);

    expect(mapped.id).toBe(tournament.id);
    expect(mapped.winner).toBeNull();
  });

  it("skips a participant whose team was not loaded", () => {
    const tournament = stage();
    entry(tournament, "gentle-mates");

    const orphan = Object.assign(new TournamentParticipant(), {
      team: em.getReference(Team, "unloaded-team"),
      tournament,
    });

    tournament.participants.add(orphan);

    expect(toTournament(tournament).participants.map((p) => p.team?.id)).toStrictEqual([
      "gentle-mates",
    ]);
  });
});

describe(toParticipant, () => {
  it("returns null when the tournament relation is missing", () => {
    const participant = entry(stage(), "gentle-mates");
    Object.assign(participant, { tournament: undefined });

    expect(toParticipant(participant)).toBeNull();
  });

  it("drops players that were not loaded", () => {
    const participant = entry(stage(), "gentle-mates");
    participant.players.add(
      Object.assign(new Player(), { id: "m0nkey-m00n", name: "M0nkey M00n" }),
    );
    participant.players.add(em.getReference(Player, "unloaded-player"));

    expect(toParticipant(participant)?.players.map((p) => p.id)).toStrictEqual(["m0nkey-m00n"]);
  });
});

const renamedStage = (beginAt: string) => {
  const tournament = Object.assign(stage(), { beginAt: new Date(beginAt) });
  const participant = entry(tournament, "fixture");
  Object.assign(participant.team ?? {}, {
    aliases: [
      {
        from: "2020-01-01",
        id: "a1",
        logoUrl: null,
        name: "Fixture Origins",
        pandascoreId: null,
        sourceUrl: "https://x.com/fixture/status/1",
        to: "2022-06-01",
      },
    ],
    name: "Fixture Now",
  });

  return { participant, tournament };
};

describe("names in force on the date", () => {
  it("shows the stage participants under the name they used when the stage began", () => {
    const { tournament } = renamedStage("2021-05-01T18:00:00Z");

    const team = toTournament(tournament).participants[0]?.team;

    expect(team).toMatchObject({ id: "fixture", name: "Fixture Origins" });
  });

  it("names a match side after the match date and keeps the slug on the same name", () => {
    const { tournament, participant } = renamedStage("2022-05-30T18:00:00Z");

    const match = Object.assign(new Match(), {
      beginAt: new Date("2022-06-02T18:00:00Z"),
      name: "Final",
      tournament,
    });

    match.participants.add(participant);
    match.participants.add(entry(tournament, "opponent"));

    expect(toMatch(match).participants[0]?.team?.name).toBe("Fixture Now");
    expect(toTournament(tournament).participants[0]?.team?.name).toBe("Fixture Origins");
    expect(toMatchSlug(match)).toMatch(/^fixture-now-vs-opponent-/u);
  });
});

const bracket = () => {
  const tournament = stage();
  const feeder = Object.assign(new Match(), { name: "Semifinal", tournament });
  feeder.participants.add(entry(tournament, "karmine-corp"));
  feeder.participants.add(entry(tournament, "vitality"));

  const final = Object.assign(new Match(), { firstSideEmpty: true, name: "Final", tournament });
  final.participants.add(entry(tournament, "falcons"));
  final.previousMatches.add(
    Object.assign(new BracketLink(), {
      match: final,
      previousMatch: feeder,
      slot: 0,
      type: "winner",
    }),
  );

  return { feeder, final };
};

describe("pending sides", () => {
  it("names both teams of an undecided feeder on the side it feeds", () => {
    const { final } = bracket();

    expect(toMatch(final).pendingSideNames()).toStrictEqual([
      { candidates: ["karmine-corp", "vitality"], slot: 0 },
    ]);
  });

  it("leaves the side unknown once the feeder has a winner", () => {
    const { feeder, final } = bracket();
    feeder.winner = feeder.participants.getItems()[0] ?? null;

    expect(toMatch(final).pendingSides).toStrictEqual([]);
  });
});
