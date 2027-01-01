import type { EntityManager } from "@mikro-orm/postgresql";
import { DATA_SOURCES } from "@sarpbc/types";
import { z } from "zod";
import { isRedistributable } from "../../../common/domain/data-source";
import { Player, Team } from "../../../roster/infrastructure/roster-persistence";
import type { RankingSources } from "../../application/ports";

const SOURCES = DATA_SOURCES.filter(isRedistributable);

const placeholders = (values: readonly string[]) => values.map(() => "?").join(", ");

const RANKED_STAGE = `"t"."format" = '3v3' and "t"."source" in (${placeholders(SOURCES)})`;

const eventRows = z.array(
  z.object({
    category_id: z.string().nullable(),
    end_at: z.coerce.date(),
    id: z.string(),
    name: z.string(),
    slug: z.string(),
  }),
);

const seriesRows = z.array(
  z.object({
    at: z.coerce.date(),
    event_id: z.string(),
    loser_team_id: z.string(),
    winner_team_id: z.string(),
  }),
);

const eventPlayerRows = z
  .array(z.object({ event_id: z.string(), player_id: z.string(), team_id: z.string() }))
  .transform((rows) =>
    rows.map((row) => ({ eventId: row.event_id, playerId: row.player_id, teamId: row.team_id })),
  );

const contractRows = z.array(
  z.object({
    end_date: z.coerce.date().nullable(),
    player_id: z.string(),
    start_date: z.coerce.date(),
    team_id: z.string(),
  }),
);

const teamLeagueRows = z
  .array(z.object({ league_slug: z.string(), team_id: z.string() }))
  .transform((rows) => rows.map((row) => ({ leagueSlug: row.league_slug, teamId: row.team_id })));

export class RankingQueries implements RankingSources {
  constructor(private readonly em: EntityManager) {}

  async events(from: Date, to: Date) {
    const rows = eventRows.parse(
      await this.em.execute(
        `select "e"."id", "e"."name", "e"."slug", max("t"."end_at") as "end_at", "re"."category_id"
        from "tournament_event" "e"
        join "tournament" "t" on "t"."event_id" = "e"."id"
        left join "ranking_event" "re" on "re"."event_id" = "e"."id"
        group by "e"."id", "re"."category_id"
        having bool_and("t"."end_at" is not null)
          and bool_or(${RANKED_STAGE})
          and max("t"."end_at") > ? and max("t"."end_at") <= ?
        order by max("t"."end_at") desc, "e"."name"`,
        [...SOURCES, from, to],
      ),
    );

    return rows.map(({ end_at: endAt, category_id: categoryId, ...event }) => ({
      ...event,
      categoryId,
      endAt,
    }));
  }

  async series(eventIds: string[]) {
    if (eventIds.length === 0) {
      return [];
    }

    const rows = seriesRows.parse(
      await this.em.execute(
        `select "t"."event_id", coalesce("m"."begin_at", "m"."end_at") as "at",
          "w"."team_id" as "winner_team_id", "l"."team_id" as "loser_team_id"
        from "match" "m"
        join "tournament" "t" on "t"."id" = "m"."tournament_id"
        join "tournament_participant" "w" on "w"."id" = "m"."winner_id"
        join "match_participants" "mp"
          on "mp"."match_id" = "m"."id" and "mp"."tournament_participant_id" <> "m"."winner_id"
        join "tournament_participant" "l" on "l"."id" = "mp"."tournament_participant_id"
        join "team" "wt" on "wt"."id" = "w"."team_id"
        join "team" "lt" on "lt"."id" = "l"."team_id"
        where ${RANKED_STAGE} and "m"."source" in (${placeholders(SOURCES)})
          and "t"."name" !~* 'tie[ -]*breaker'
          and not "wt"."national" and not "lt"."national"
          and coalesce("m"."begin_at", "m"."end_at") is not null
          and "t"."event_id" in (${placeholders(eventIds)})
        order by "at", "m"."id"`,
        [...SOURCES, ...SOURCES, ...eventIds],
      ),
    );

    return rows.map((row) => ({
      at: row.at,
      eventId: row.event_id,
      teamIds: [row.winner_team_id, row.loser_team_id],
      winnerTeamId: row.winner_team_id,
    }));
  }

  async lineups(eventIds: string[]) {
    return await this.eventPlayers(
      `"match_lineup_player" "played" on "played"."participant_id" = "tp"."id"`,
      eventIds,
    );
  }

  async stageRosters(eventIds: string[]) {
    return await this.eventPlayers(
      `"tournament_participant_players" "played" on "played"."tournament_participant_id" = "tp"."id"`,
      eventIds,
    );
  }

  async activeContracts(from: Date) {
    const rows = contractRows.parse(
      await this.em.execute(
        `select "player_id", "team_id", "start_date", "end_date"
        from "contract"
        where "role" = 'active' and ("end_date" is null or "end_date" >= ?)
        order by "start_date", "id"`,
        [from],
      ),
    );

    return rows.map((row) => ({
      endDate: row.end_date,
      playerId: row.player_id,
      startDate: row.start_date,
      teamId: row.team_id,
    }));
  }

  async latestLeagues(teamIds: string[], leagueSlugs: string[]) {
    if (teamIds.length === 0) {
      return [];
    }

    return teamLeagueRows.parse(
      await this.em.execute(
        `select distinct on ("tp"."team_id") "tp"."team_id", "l"."slug" as "league_slug"
        from "tournament_participant" "tp"
        join "tournament" "t" on "t"."id" = "tp"."tournament_id"
        join "league" "l" on "l"."id" = "t"."league_id"
        where "t"."source" in (${placeholders(SOURCES)})
          and "l"."slug" in (${placeholders(leagueSlugs)})
          and "tp"."team_id" in (${placeholders(teamIds)})
        order by "tp"."team_id", coalesce("t"."begin_at", "t"."end_at") desc nulls last, "t"."id"`,
        [...SOURCES, ...leagueSlugs, ...teamIds],
      ),
    );
  }

  async teams(ids: string[]) {
    const teamRows = await this.em.find(Team, { id: { $in: ids } }, { orderBy: { name: "ASC" } });

    return teamRows.map((team) => ({
      darkModeImageUrl: team.darkModeImageUrl,
      id: team.id,
      imageUrl: team.imageUrl,
      logoDarkUrl: team.logoDarkUrl,
      logoLightUrl: team.logoLightUrl,
      name: team.name,
      slug: team.slug,
    }));
  }

  async players(ids: string[]) {
    const players = await this.em.find(Player, { id: { $in: ids } }, { orderBy: { name: "ASC" } });

    return players.map(({ id, name, slug }) => ({ id, name, slug }));
  }

  private async eventPlayers(playersJoin: string, eventIds: string[]) {
    if (eventIds.length === 0) {
      return [];
    }

    return eventPlayerRows.parse(
      await this.em.execute(
        `select distinct "t"."event_id", "tp"."team_id", "played"."player_id"
        from "tournament_participant" "tp"
        join "tournament" "t" on "t"."id" = "tp"."tournament_id"
        join ${playersJoin}
        where ${RANKED_STAGE} and "tp"."team_id" is not null
          and "t"."event_id" in (${placeholders(eventIds)})`,
        [...SOURCES, ...eventIds],
      ),
    );
  }
}
