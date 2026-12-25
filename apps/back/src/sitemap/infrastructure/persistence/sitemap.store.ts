import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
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
import type { MatchSitemapRow, SitemapQueries } from "../../application/ports";

const matchRows = z.array(
  z.object({
    end_at: z.coerce.date().nullable(),
    event_slug: z.string(),
    name: z.string(),
    participants: z.array(z.object({ id: z.string(), teamId: z.string().nullable() })),
    played_at: z.coerce.date().nullable(),
    public_id: z.coerce.number(),
    stage_slug: z.string(),
    status: z.string().nullable(),
    updated_at: z.coerce.date(),
  }),
);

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
    const [rows, teams, lineups] = await Promise.all([
      this.em.getConnection().execute(
        `select m.public_id, m.name, m.status, m.updated_at, m.end_at,
          coalesce(m.begin_at, t.begin_at) as played_at, t.slug as stage_slug,
          e.slug as event_slug, coalesce(sides.participants, '[]'::json) as participants
        from match m
        join tournament t on t.id = m.tournament_id
        join tournament_event e on e.id = t.event_id
        left join (
          select mp.match_id,
            json_agg(json_build_object('id', tp.id, 'teamId', tp.team_id) order by mp.id)
              as participants
          from match_participants mp
          join tournament_participant tp on tp.id = mp.tournament_participant_id
          group by mp.match_id
        ) sides on sides.match_id = m.id
        order by m.public_id`,
      ),
      this.em.find(Team, {}, { fields: ["name", "aliases"] }),
      this.em.find(
        TournamentParticipant,
        { team: null },
        { fields: ["players.name"], populate: ["players"] },
      ),
    ]);

    const teamsById = new Map(teams.map((team) => [team.id, team]));

    const playersByLineup = new Map(
      lineups.map(({ id, players }) => [id, players.getItems().map(({ name }) => ({ name }))]),
    );

    return matchRows.parse(rows).map((row) => ({
      lastmod: contentLastmod(row.updated_at, row.end_at),
      name: row.name,
      participants: row.participants.map(({ id, teamId }) => {
        const team = teamId === null ? undefined : teamsById.get(teamId);

        return {
          players: team ? [] : (playersByLineup.get(id) ?? []),
          team: team ? { name: teamNameAt(team, row.played_at) } : null,
        };
      }),
      publicId: row.public_id,
      status: row.status,
      tournament: { event: { slug: row.event_slug }, slug: row.stage_slug },
    })) satisfies MatchSitemapRow[];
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
