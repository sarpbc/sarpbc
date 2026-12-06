import { EntityManager } from "@mikro-orm/postgresql";
import type {
  DataSource,
  OnThisDayFactLinkInput,
  OnThisDayFact as OnThisDayFactView,
} from "@sarpbc/types";
import { participantName } from "@sarpbc/utils";
import { isRedistributable } from "../../../common/domain/data-source";
import { Player, Team } from "../../../roster/infrastructure/roster-persistence";
import {
  Match,
  Tournament,
  toMatchSlug,
} from "../../../tournament/infrastructure/competition-persistence";
import type { OnThisDayFactStore } from "../../application/ports";
import type { OnThisDayFactFields } from "../../domain/on-this-day-fact";
import { OnThisDayFact } from "./on-this-day-fact.entities";

const FACT_POPULATE = [
  "player",
  "team",
  "tournament.event",
  "match.tournament.event",
  "match.participants.team",
  "match.participants.players",
] as const;

const matchSource = (match: Match) =>
  isRedistributable(match.source) ? match.tournament.source : (match.source satisfies DataSource);

const matchName = (match: Match) => {
  const sides = match.participants
    .getItems()
    .map((participant) =>
      participantName({ players: participant.players.getItems(), team: participant.team }),
    );

  return sides.length === 2 ? sides.join(" vs ") : match.name;
};

const toLink = (({ player, team, tournament, match }: OnThisDayFact) => {
  if (player) {
    return { id: player.id, kind: "player", name: player.name, slug: player.slug, source: null };
  }

  if (team) {
    return { id: team.id, kind: "team", name: team.name, slug: team.slug, source: null };
  }

  if (tournament) {
    return {
      event: { name: tournament.event.name, slug: tournament.event.slug },
      id: tournament.id,
      kind: "tournament",
      name: tournament.name,
      slug: tournament.slug,
      source: tournament.source,
    };
  }

  if (match) {
    return {
      id: match.id,
      kind: "match",
      name: matchName(match),
      publicId: match.publicId,
      slug: toMatchSlug(match),
      source: matchSource(match),
    };
  }

  return null;
}) satisfies (row: OnThisDayFact) => OnThisDayFactView["link"];

const toFact = (row: OnThisDayFact) => ({
  day: row.day,
  id: row.id,
  link: toLink(row),
  month: row.month,
  sourceUrl: row.sourceUrl,
  textEn: row.textEn,
  textFr: row.textFr,
  year: row.year,
});

export class OnThisDayFactPersistence implements OnThisDayFactStore {
  constructor(private readonly em: EntityManager) {}

  async list() {
    const rows = await this.em.find(
      OnThisDayFact,
      {},
      {
        orderBy: [{ month: "ASC" }, { day: "ASC" }, { year: "ASC" }, { createdAt: "ASC" }],
        populate: FACT_POPULATE,
      },
    );

    return rows.map(toFact);
  }

  async onDay(month: number, day: number) {
    const rows = await this.em.find(
      OnThisDayFact,
      { day, month },
      { orderBy: [{ year: "DESC" }, { createdAt: "ASC" }], populate: FACT_POPULATE },
    );

    return rows.map(toFact);
  }

  async find(id: string) {
    const row = await this.em.findOne(OnThisDayFact, { id }, { populate: FACT_POPULATE });

    return row ? toFact(row) : null;
  }

  async linkExists({ kind, id }: OnThisDayFactLinkInput) {
    switch (kind) {
      case "player": {
        return (await this.em.count(Player, { id, mergedInto: null })) > 0;
      }

      case "team": {
        return (await this.em.count(Team, { id, mergedInto: null })) > 0;
      }

      case "tournament": {
        return (await this.em.count(Tournament, { id })) > 0;
      }

      case "match": {
        return (await this.em.count(Match, { id })) > 0;
      }

      default: {
        const exhaustive: never = kind;

        return exhaustive;
      }
    }
  }

  async save(id: string, { link, ...fields }: OnThisDayFactFields) {
    const row = (await this.em.findOne(OnThisDayFact, { id })) ?? new OnThisDayFact();
    Object.assign(row, {
      id,
      ...fields,
      match: link?.kind === "match" ? this.em.getReference(Match, link.id) : null,
      player: link?.kind === "player" ? this.em.getReference(Player, link.id) : null,
      team: link?.kind === "team" ? this.em.getReference(Team, link.id) : null,
      tournament: link?.kind === "tournament" ? this.em.getReference(Tournament, link.id) : null,
    });
    await this.em.persist(row).flush();
  }

  async remove(id: string) {
    return (await this.em.nativeDelete(OnThisDayFact, { id })) > 0;
  }
}
