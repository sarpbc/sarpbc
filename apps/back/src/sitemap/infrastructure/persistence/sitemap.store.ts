import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { CONTRACT_ROLES, OVERALL_STATS_MIN_GAMES, STAFF_CONTRACT_ROLES } from "@sarpbc/types";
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
import type {
  ContractPageRow,
  MatchSitemapRow,
  PageChangeQueries,
  SitemapQueries,
  TouchedMatchRow,
  TouchedStageRow,
} from "../../application/ports";

const side = z.object({ id: z.string(), teamId: z.string().nullable() });

const slugColumns = {
  event_slug: z.string(),
  name: z.string(),
  participants: z.array(side),
  played_at: z.coerce.date().nullable(),
  public_id: z.coerce.number(),
  stage_slug: z.string(),
  status: z.string().nullable(),
};

const slugRow = z.object(slugColumns);

const matchRows = z.array(
  slugRow.extend({ end_at: z.coerce.date().nullable(), updated_at: z.coerce.date() }),
);

const touchedMatchRows = z.array(
  slugRow.extend({
    begin_at: z.coerce.date().nullable(),
    id: z.string(),
    participants: z.array(side.extend({ score: z.number().nullable() })),
    winner_id: z.string().nullable(),
  }),
);

const contractRows = z.array(
  z.object({
    end_date: z.coerce.date().nullable(),
    id: z.string(),
    player_slug: z.string(),
    role: z.enum(CONTRACT_ROLES),
    start_date: z.coerce.date(),
    team_slug: z.string(),
  }),
);

const stageRows = z.array(
  z.object({
    begin_at: z.coerce.date().nullable(),
    end_at: z.coerce.date().nullable(),
    event_slug: z.string(),
    has_matches: z.boolean(),
    id: z.string(),
    name: z.string(),
    slug: z.string(),
  }),
);

// WARNING: imports and syncs rewrite updatedAt on every row, so a finished match or stage is dated by its end.
const contentLastmod = (updatedAt: Date, endAt: Date | null) =>
  new Date(endAt && endAt < updatedAt ? endAt : updatedAt);

export class SitemapStore implements SitemapQueries, PageChangeQueries {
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
    const [rows, { slugSource }] = await Promise.all([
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
      this.matchNaming(),
    ]);

    return matchRows.parse(rows).map((row) => ({
      ...slugSource(row),
      lastmod: contentLastmod(row.updated_at, row.end_at),
      publicId: row.public_id,
      status: row.status,
    })) satisfies MatchSitemapRow[];
  }

  // WARNING: keep the sides filtered before they are grouped: grouping every side of every match takes half a second.
  async touchedMatches(since: Date) {
    const rows = touchedMatchRows.parse(
      await this.em.getConnection().execute(
        `with touched as (
          select id, public_id, name, status, begin_at, winner_id, tournament_id
          from match where updated_at > ?
        )
        select m.id, m.public_id, m.name, m.status, m.begin_at, m.winner_id,
          coalesce(m.begin_at, t.begin_at) as played_at, t.slug as stage_slug,
          e.slug as event_slug, coalesce(sides.participants, '[]'::json) as participants
        from touched m
        join tournament t on t.id = m.tournament_id
        join tournament_event e on e.id = t.event_id
        left join (
          select mp.match_id,
            json_agg(
              json_build_object('id', tp.id, 'teamId', tp.team_id, 'score', r.score) order by mp.id
            ) as participants
          from match_participants mp
          join tournament_participant tp on tp.id = mp.tournament_participant_id
          left join match_result r on r.match_id = mp.match_id and r.participant_id = tp.id
          where mp.match_id in (select id from touched)
          group by mp.match_id
        ) sides on sides.match_id = m.id`,
        [since],
      ),
    );

    const { slugSource, teamsById } = await this.matchNaming(
      rows.flatMap(({ participants }) => participants),
    );

    return rows.map((row) => ({
      ...slugSource(row),
      beginAt: row.begin_at,
      id: row.id,
      publicId: row.public_id,
      scores: row.participants.flatMap(({ score }) => score ?? []),
      status: row.status,
      teamSlugs: row.participants.flatMap(({ teamId }) => teamsById.get(teamId ?? "")?.slug ?? []),
      winnerId: row.winner_id,
    })) satisfies TouchedMatchRow[];
  }

  async touchedStages(since: Date) {
    const rows = await this.em.getConnection().execute(
      `select t.id, t.slug, t.name, t.begin_at, t.end_at, e.slug as event_slug,
        exists (select 1 from match m where m.tournament_id = t.id) as has_matches
      from tournament t
      join tournament_event e on e.id = t.event_id
      where t.updated_at > ? or exists (
        select 1 from match m where m.tournament_id = t.id and m.updated_at > ?
      )`,
      [since, since],
    );

    return stageRows.parse(rows).map((row) => ({
      beginAt: row.begin_at,
      endAt: row.end_at,
      eventSlug: row.event_slug,
      hasMatches: row.has_matches,
      id: row.id,
      name: row.name,
      slug: row.slug,
    })) satisfies TouchedStageRow[];
  }

  async contracts() {
    const rows = await this.em.getConnection().execute(
      `select c.id, c.role, c.start_date, c.end_date, p.slug as player_slug, t.slug as team_slug
      from contract c
      join player p on p.id = c.player_id and p.merged_into_id is null
      join team t on t.id = c.team_id and t.merged_into_id is null`,
    );

    return contractRows.parse(rows).map((row) => ({
      endDate: row.end_date,
      id: row.id,
      playerSlug: row.player_slug,
      role: row.role,
      startDate: row.start_date,
      teamSlug: row.team_slug,
    })) satisfies ContractPageRow[];
  }

  private async matchNaming(sides?: z.infer<typeof side>[]) {
    const [teams, lineups] = await Promise.all([
      this.em.find(
        Team,
        sides ? { id: { $in: [...new Set(sides.flatMap(({ teamId }) => teamId ?? []))] } } : {},
        { fields: ["name", "aliases", "slug"] },
      ),
      this.em.find(
        TournamentParticipant,
        { ...(sides && { id: { $in: sides.map(({ id }) => id) } }), team: null },
        { fields: ["players.name"], populate: ["players"] },
      ),
    ]);

    const teamsById = new Map(teams.map((team) => [team.id, team]));

    const playersByLineup = new Map(
      lineups.map(({ id, players }) => [id, players.getItems().map(({ name }) => ({ name }))]),
    );

    const slugSource = (row: z.infer<typeof slugRow>) => ({
      name: row.name,
      participants: row.participants.map(({ id, teamId }) => {
        const team = teamId === null ? undefined : teamsById.get(teamId);

        return {
          players: team ? [] : (playersByLineup.get(id) ?? []),
          team: team ? { name: teamNameAt(team, row.played_at) } : null,
        };
      }),
      tournament: { event: { slug: row.event_slug }, slug: row.stage_slug },
    });

    return { slugSource, teamsById };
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
