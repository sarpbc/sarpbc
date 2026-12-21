import { EntityManager } from "@mikro-orm/postgresql";
import { OVERALL_STATS_MIN_GAMES, STAFF_CONTRACT_ROLES } from "@sarpbc/types";
import { Post } from "../../../forum/infrastructure/forum-persistence";
import { WEEKLY_DIGEST_NEWS_TYPE } from "../../../news/domain/news-type";
import { NewsArticle } from "../../../news/infrastructure/news-persistence";
import {
  Contract,
  PLAYER_NATIONALITY_CODE,
  Player,
  Team,
  teamNameAt,
} from "../../../roster/infrastructure/roster-persistence";
import {
  Match,
  Tournament,
  TournamentParticipant,
} from "../../../tournament/infrastructure/competition-persistence";
import type { SitemapQueries } from "../../application/ports";

// WARNING: imports and syncs rewrite updatedAt on every row, so a finished match or stage is dated by its end.
const contentLastmod = (updatedAt: Date, endAt: Date | null) =>
  new Date(endAt && endAt < updatedAt ? endAt : updatedAt);

export class SitemapStore implements SitemapQueries {
  constructor(private readonly em: EntityManager) {}

  async news() {
    const rows = await this.em.find(
      NewsArticle,
      { isDraft: false },
      { fields: ["slug", "createdAt", "publishedAt", "updatedAt"] },
    );

    return rows.map((row) => ({
      lastmod: new Date(row.updatedAt ?? row.publishedAt ?? row.createdAt),
      slug: row.slug,
    }));
  }

  async weeklyDigests() {
    const rows = await this.em.find(
      NewsArticle,
      { isDraft: false, type: WEEKLY_DIGEST_NEWS_TYPE },
      { fields: ["createdAt", "publishedAt", "updatedAt"] },
    );

    return rows.map((row) => ({
      lastmod: new Date(row.updatedAt ?? row.publishedAt ?? row.createdAt),
      publishedAt: new Date(row.publishedAt ?? row.createdAt),
    }));
  }

  async stages() {
    const rows = await this.em.find(
      Tournament,
      {},
      { fields: ["id", "slug", "updatedAt", "endAt", "event.slug"], populate: ["event"] },
    );

    const played = await this.em.find(
      Tournament,
      { id: { $in: this.em.createQueryBuilder(Match, "m").select("m.tournament") } },
      { fields: ["id"] },
    );

    const playedIds = new Set(played.map((row) => row.id));

    return rows.map((row) => ({
      eventSlug: row.event.slug,
      hasMatches: playedIds.has(row.id),
      lastmod: contentLastmod(row.updatedAt, row.endAt),
      slug: row.slug,
    }));
  }

  async matches() {
    const rows = await this.em.find(
      Match,
      {},
      {
        fields: [
          "publicId",
          "name",
          "status",
          "updatedAt",
          "beginAt",
          "endAt",
          "participants.team.name",
          "participants.team.aliases",
          "participants.players.name",
          "tournament.slug",
          "tournament.beginAt",
          "tournament.event.slug",
        ],
        populate: ["participants.team", "participants.players", "tournament.event"],
      },
    );

    return rows.map((row) => ({
      lastmod: contentLastmod(row.updatedAt, row.endAt),
      name: row.name,
      participants: row.participants.getItems().map(({ team, players }) => ({
        players: players.getItems().map(({ name }) => ({ name })),
        team: team ? { name: teamNameAt(team, row.beginAt ?? row.tournament.beginAt) } : null,
      })),
      publicId: row.publicId,
      status: row.status,
      tournament: { event: { slug: row.tournament.event.slug }, slug: row.tournament.slug },
    }));
  }

  async playerSlugs() {
    const appeared = this.em
      .createQueryBuilder(TournamentParticipant, "tp")
      .join("tp.players", "p")
      .select("p.id");

    const rows = await this.em.find(
      Player,
      {
        $or: [{ team: { $ne: null } }, { contracts: { $some: {} } }, { id: { $in: appeared } }],
        mergedInto: null,
      },
      { fields: ["slug"] },
    );

    return rows.map((row) => row.slug);
  }

  async playerStatsSlugs() {
    const rows: { slug: string }[] = await this.em.getConnection().execute(
      `select pl.slug from match_game_player p
        join match_game_replay r on r.id = p.replay_id
        join match_game g on g.id = r.game_id
        join match m on m.id = g.match_id
        join tournament t on t.id = m.tournament_id
        join player pl on pl.id = p.player_id
        where t.source <> 'startgg' and pl.merged_into_id is null
        group by pl.id
        having count(distinct r.game_id) >= ?
        order by pl.slug`,
      [OVERALL_STATS_MIN_GAMES],
    );

    return rows.map(({ slug }) => slug);
  }

  async staffSlugs() {
    const rows = await this.em.find(
      Player,
      { contracts: { $some: { role: { $in: [...STAFF_CONTRACT_ROLES] } } }, mergedInto: null },
      { fields: ["slug"] },
    );

    return rows.map((row) => row.slug);
  }

  async teams() {
    const appeared = this.em.createQueryBuilder(TournamentParticipant, "tp").select("tp.team");
    const contracted = this.em.createQueryBuilder(Contract, "c").select("c.team");

    const rows = await this.em.find(
      Team,
      {
        $or: [
          { players: { $some: { mergedInto: null } } },
          { id: { $in: appeared } },
          { id: { $in: contracted } },
        ],
        mergedInto: null,
      },
      { fields: ["slug"] },
    );

    const rostered = await this.em.find(
      Team,
      { id: { $in: this.em.createQueryBuilder(Contract, "c").select("c.team") } },
      { fields: ["id"] },
    );

    const rosteredIds = new Set(rostered.map((row) => row.id));

    return rows.map((row) => ({ hasRoster: rosteredIds.has(row.id), slug: row.slug }));
  }

  async countryCodes() {
    const rows: { code: string }[] = await this.em
      .getConnection()
      .execute(
        `SELECT DISTINCT ${PLAYER_NATIONALITY_CODE} AS code FROM player WHERE merged_into_id IS NULL AND ${PLAYER_NATIONALITY_CODE} ~ '^[A-Z]{2}$' ORDER BY 1`,
      );

    return rows.map(({ code }) => code);
  }

  async forumPosts() {
    const rows = await this.em.find(
      Post,
      {},
      { fields: ["publicId", "title", "createdAt", "updatedAt"] },
    );

    return rows.map((row) => ({
      lastmod: new Date(row.updatedAt ?? row.createdAt),
      publicId: row.publicId,
      title: row.title,
    }));
  }
}
