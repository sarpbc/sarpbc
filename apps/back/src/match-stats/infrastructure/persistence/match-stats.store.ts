import type {
  MatchGamePlayerStats,
  MatchGameStats,
  MatchGameTeamStats,
  RecordVenue,
  StatsGrouping,
  TournamentPlayerStatsTeam,
  TournamentStatsGame,
} from "@sarpbc/types";
import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { mapSequentially } from "../../../common/application/sequentially";
import { TournamentParticipant } from "../../../tournament/infrastructure/competition-persistence";
import type { PlayerEventTally, PlayerStatsSummary, StatsScope } from "../../domain/player-stats";
import { RATED_FORMAT, rating } from "../../domain/rating";
import type { RatingInputs } from "../../domain/rating";
import type { StatsSelection } from "../../domain/stats-period";
import { HEATMAP_CELLS } from "../../domain/heatmap";
import type { HeatmapScope } from "../../domain/heatmap";
import type {
  GameAttachment,
  GameRecord,
  GameReplayRecord,
  GameStatsStore,
  PlatformAccount,
  PlayerLink,
  ReplayAppend,
  ReplayPlayerStats,
} from "../../application/ports";
import type { GameLocation, Side } from "../../domain/replay-matching";
import { MatchGame } from "./match-game.entity";
import { MatchGameExclusion } from "./match-game-exclusion.entity";
import { MatchGamePlayer } from "./match-game-player.entity";
import { MatchGameReplay } from "./match-game-replay.entity";
import { PlayerPlatformLink } from "./player-platform-link.entity";
import { ReplayAnalysis } from "./replay-analysis.entity";
import { nameOf } from "./participant-name";
import { toLink } from "./player-link.store";

const STATS_FROM = `from match_game_player p
  join match_game_replay r on r.id = p.replay_id
  join match_game g on g.id = r.game_id
  join match m on m.id = g.match_id
  join tournament t on t.id = m.tournament_id
  join tournament_participant part on part.id =
    case when p.side = 'blue' then g.blue_participant_id else g.orange_participant_id end`;

const PLAYED_ON = "coalesce(r.played_at, m.begin_at, t.begin_at)";

const REDISTRIBUTABLE = "t.source <> 'startgg'";

type SqlParam = string | number | Date;

const TOURNAMENT_TYPES = {
  lan: "offline",
  online: "online",
} as const satisfies Record<RecordVenue, string>;

const TEAM_BY_SLUG = "(select id from team where slug = ?)";

const OPPONENT_TEAM = `(select opponent.team_id from tournament_participant opponent
  where opponent.id =
    case when p.side = 'blue' then g.orange_participant_id else g.blue_participant_id end)`;

const redistributableIn = ({
  range: { from, to },
  format,
  venue,
  teamSlug,
  opponentSlug,
}: StatsSelection) => {
  const filters = [REDISTRIBUTABLE];
  const params: SqlParam[] = [];

  if (format) {
    filters.push("t.format = ?");
    params.push(format);
  }

  if (venue) {
    filters.push(`coalesce(t.type, '${TOURNAMENT_TYPES.online}') = ?`);
    params.push(TOURNAMENT_TYPES[venue]);
  }

  if (teamSlug !== null) {
    filters.push(`part.team_id = ${TEAM_BY_SLUG}`);
    params.push(teamSlug);
  }

  if (opponentSlug !== null) {
    filters.push(`${OPPONENT_TEAM} = ${TEAM_BY_SLUG}`);
    params.push(opponentSlug);
  }

  if (from) {
    filters.push(`${PLAYED_ON} >= ?`);
    params.push(from);
  }

  if (to) {
    filters.push(`${PLAYED_ON} < ?`);
    params.push(to);
  }

  return { filter: filters.join(" and "), params };
};

const scopeFilter = (scope: StatsScope) => {
  switch (scope.kind) {
    case "tournaments": {
      const ids = scope.ids.map(() => "?").join(", ");

      return {
        events: {
          params: scope.ids satisfies SqlParam[],
          sql: `select st.event_id from tournament st where st.id in (${ids})`,
        },
        filter: `m.tournament_id in (${ids})`,
        minGames: { count: 1, per: "team" as const },
        params: scope.ids satisfies SqlParam[],
      };
    }

    case "redistributable": {
      return {
        ...redistributableIn(scope.selection),
        events: null,
        minGames: scope.minGames,
      };
    }

    default: {
      const exhaustive: never = scope;

      return exhaustive;
    }
  }
};

const LINEUP = "case when part.team_id is null then part.id end";

const TALLY_GROUP = `p.player_id, part.team_id, ${LINEUP}`;

// WARNING: the overall row of a player counts each game once whatever the team, which the rows per team cannot add up to.
const regularPlayers = (per: StatsGrouping) => {
  switch (per) {
    case "player": {
      return {
        groups: `grouping sets ((${TALLY_GROUP}), (p.player_id))`,
        regular: "tally.player_games >= ?",
      };
    }

    case "team": {
      return { groups: TALLY_GROUP, regular: "tally.games >= ?" };
    }

    default: {
      const exhaustive: never = per;

      return exhaustive;
    }
  }
};

const count = z.coerce.number().int().nonnegative();

const amount = z.coerce.number().nonnegative();

// WARNING: these read the columns generated from ballchasing_stats; naming the object itself makes every row carry it through the joins and sorts.
const RATED_ROW = `p.has_ballchasing_stats and p.seconds_played > 0
  and t.format = '${RATED_FORMAT}'`;

const RATED = `filter (where ${RATED_ROW})`;

const GOAL_DIFFERENCE = `case when p.side = 'blue' then r.blue_goals - r.orange_goals
  else r.orange_goals - r.blue_goals end`;

const TEAM_KEY = "coalesce(part.team_id::text, part.id)";

// WARNING: a real cast straight to numeric keeps 6 digits; through float8 it keeps the stored play time.
const exact = (seconds: string) => `${seconds}::float8::numeric`;

interface EventSelection {
  params: readonly SqlParam[];
  sql: string;
}

const eventOfMatch = (matchId: string): EventSelection => ({
  params: [matchId],
  sql: `select st.event_id from match sm join tournament st on st.id = sm.tournament_id
    where sm.id = ?`,
});

const eventsOfPlayer = (playerId: string): EventSelection => ({
  params: [playerId],
  sql: `select st.event_id from match_game_player sp
    join match_game_replay sr on sr.id = sp.replay_id
    join match_game sg on sg.id = sr.game_id
    join match sm on sm.id = sg.match_id
    join tournament st on st.id = sm.tournament_id
    where sp.player_id = ?`,
});

// WARNING: the selection's parameters bind before those of the query that reads team_strength.
const teamStrength = (events: EventSelection | null) => `team_strength as (
  select event_id, team_key, sum(goal_difference) * 300 / sum(seconds) as goal_difference_rate
  from (
    select t.event_id, ${TEAM_KEY} as team_key, max(${GOAL_DIFFERENCE}) as goal_difference,
      ${exact("max(p.seconds_played)")} as seconds
    ${STATS_FROM}
    where ${RATED_ROW}${events ? ` and t.event_id in (${events.sql})` : ""}
    group by t.event_id, team_key, r.id
  ) sides
  group by event_id, team_key
)`;

const OPPONENT_STRENGTH = `join tournament_participant opp on opp.id =
    case when p.side = 'blue' then g.orange_participant_id else g.blue_participant_id end
  left join team_strength os on os.event_id = t.event_id
    and os.team_key = coalesce(opp.team_id::text, opp.id)`;

// WARNING: every sum here is an integer or a numeric, so it is exact; a float sum changes with the order Postgres reads the rows in.
const RATING_COLUMNS = `coalesce(sum(${exact("p.seconds_played")}) ${RATED}, 0) as rated_seconds,
  coalesce(sum(p.goals) ${RATED}, 0) as rated_goals,
  coalesce(sum(p.assists) ${RATED}, 0) as rated_assists,
  coalesce(sum(p.saves) ${RATED}, 0) as rated_saves,
  coalesce(sum(p.shots) ${RATED}, 0) as rated_shots,
  coalesce(sum(coalesce(p.ballchasing_goals_conceded_as_last_defender, 0)) ${RATED}, 0)
    as rated_goals_conceded_as_last_defender,
  coalesce(sum(coalesce(p.ballchasing_seconds_behind_ball, 0)) ${RATED}, 0)
    as rated_seconds_behind_ball,
  coalesce(sum(coalesce(p.ballchasing_seconds_offensive_third, 0)) ${RATED}, 0)
    as rated_seconds_offensive_third,
  coalesce(sum(coalesce(p.ballchasing_small_pads_stolen, 0)) ${RATED}, 0)
    as rated_small_pads_stolen,
  coalesce(sum(coalesce(p.ballchasing_demolitions_taken, 0)) ${RATED}, 0) as rated_demolitions_taken,
  coalesce(sum(${GOAL_DIFFERENCE}) ${RATED}, 0) as rated_goal_difference,
  coalesce(sum(coalesce(os.goal_difference_rate, 0) * ${exact("p.seconds_played")}) ${RATED}, 0)
    as rated_opponent_strength`;

const ratingColumns = {
  rated_assists: count,
  rated_demolitions_taken: amount,
  rated_goal_difference: z.coerce.number(),
  rated_goals: count,
  rated_goals_conceded_as_last_defender: amount,
  rated_opponent_strength: z.coerce.number(),
  rated_saves: count,
  rated_seconds: amount,
  rated_seconds_behind_ball: amount,
  rated_seconds_offensive_third: amount,
  rated_shots: count,
  rated_small_pads_stolen: amount,
};

const toRatingInputs = (row: z.infer<z.ZodObject<typeof ratingColumns>>) =>
  ({
    assists: row.rated_assists,
    demolitionsTaken: row.rated_demolitions_taken,
    goalDifference: row.rated_goal_difference,
    goals: row.rated_goals,
    goalsConcededAsLastDefender: row.rated_goals_conceded_as_last_defender,
    opponentStrength: row.rated_opponent_strength,
    saves: row.rated_saves,
    seconds: row.rated_seconds,
    secondsBehindBall: row.rated_seconds_behind_ball,
    secondsOffensiveThird: row.rated_seconds_offensive_third,
    shots: row.rated_shots,
    smallPadsStolen: row.rated_small_pads_stolen,
  }) satisfies RatingInputs;

const matchRatingRows = z.array(
  z.object({
    account: z.string(),
    game_id: z.string(),
    platform: z.string(),
    side: z.enum(["blue", "orange"]),
    unrated: count,
    ...ratingColumns,
  }),
);

const accountKey = (side: Side, platform: string, account: string) =>
  JSON.stringify([side, platform, account]);

const summaryRows = z.array(z.object({ games: count, unlinked_accounts: count }));

const statsTeamColumns = {
  team_dark_mode_image_url: z.string().nullable(),
  team_id: z.string().nullable(),
  team_image_url: z.string().nullable(),
  team_logo_dark_url: z.string().nullable(),
  team_logo_light_url: z.string().nullable(),
  team_name: z.string().nullable(),
  team_slug: z.string().nullable(),
};

const TEAM_COLUMNS = `tm.id as team_id, tm.name as team_name, tm.slug as team_slug,
  tm.image_url as team_image_url, tm.dark_mode_image_url as team_dark_mode_image_url,
  tm.logo_light_url as team_logo_light_url, tm.logo_dark_url as team_logo_dark_url`;

const toStatsTeam = (
  row: z.infer<z.ZodObject<typeof statsTeamColumns>> & { lineup_id: string | null },
  lineups: Map<string, string>,
) =>
  ({
    darkModeImageUrl: row.team_dark_mode_image_url,
    id: row.team_id,
    imageUrl: row.team_image_url,
    logoDarkUrl: row.team_logo_dark_url,
    logoLightUrl: row.team_logo_light_url,
    name: row.team_name ?? lineups.get(row.lineup_id ?? "") ?? "",
    slug: row.team_slug,
  }) satisfies TournamentPlayerStatsTeam;

const tallyRows = z.array(
  z.object({
    assists: count,
    current_team_dark_mode_image_url: z.string().nullable(),
    current_team_image_url: z.string().nullable(),
    current_team_logo_dark_url: z.string().nullable(),
    current_team_logo_light_url: z.string().nullable(),
    current_team_name: z.string().nullable(),
    current_team_slug: z.string().nullable(),
    demolitions: count,
    games: count,
    goals: count,
    last_played_at: z.coerce.date().nullable(),
    lineup_id: z.string().nullable(),
    player_id: z.string(),
    player_name: z.string(),
    player_nationality: z.string().nullable(),
    player_slug: z.string(),
    saves: count,
    shots: count,
    team_goals: count,
    ...ratingColumns,
    ...statsTeamColumns,
  }),
);

const heatmapCells = z.array(z.number().int().nonnegative()).length(HEATMAP_CELLS);

const matchHeatmapRows = z.array(
  z.object({
    game_number: count,
    heatmap: heatmapCells,
    name: z.string(),
    platform: z.string(),
    platform_id: z.string().nullable(),
    player_id: z.string().nullable(),
    player_name: z.string().nullable(),
    player_slug: z.string().nullable(),
    side: z.enum(["blue", "orange"]),
  }),
);

const playerHeatmapRows = z.array(z.object({ game_id: z.string(), heatmap: heatmapCells }));

const heatmapScopeFilter = (scope: HeatmapScope) => {
  switch (scope.kind) {
    case "stage": {
      return { filter: `${REDISTRIBUTABLE} and m.tournament_id = ?`, params: [scope.id] };
    }

    case "event": {
      return { filter: `${REDISTRIBUTABLE} and t.event_id = ?`, params: [scope.id] };
    }

    case "career": {
      return redistributableIn(scope.selection);
    }

    default: {
      const exhaustive: never = scope;

      return exhaustive;
    }
  }
};

const eventTallyRows = z.array(
  z.object({
    assists: count,
    demolitions: count,
    event_id: z.string(),
    event_name: z.string(),
    event_slug: z.string(),
    games: count,
    goals: count,
    last_played_at: z.coerce.date().nullable(),
    lineup_id: z.string().nullable(),
    saves: count,
    shots: count,
    team_goals: count,
    ...ratingColumns,
    ...statsTeamColumns,
  }),
);

const STAT_KEYS = ["goals", "assists", "saves", "shots", "demolitions"] as const;

type ReplayScore = Pick<
  MatchGameReplay,
  "ballchasingId" | "playedAt" | "blueGoals" | "orangeGoals"
>;

const replaysOf = (game: MatchGame) =>
  game.replays.getItems().toSorted((a, b) => a.position - b.position);

const goalsOf = (replays: readonly ReplayScore[], side: Side) =>
  replays.reduce(
    (sum, replay) => sum + (side === "blue" ? replay.blueGoals : replay.orangeGoals),
    0,
  );

type GameRatings = ReadonlyMap<string, RatingInputs>;

const teamPlayers = (replays: readonly MatchGameReplay[], side: Side, ratings: GameRatings) => {
  const players = new Map<string, MatchGamePlayerStats>();

  for (const row of replays.flatMap((replay) => replay.players.getItems())) {
    if (row.side !== side) {
      continue;
    }

    const key = accountKey(side, row.platform, row.platformId ?? row.name);
    const known = players.get(key);

    if (known) {
      for (const stat of STAT_KEYS) {
        known[stat] += row[stat];
      }

      continue;
    }

    const inputs = ratings.get(key);

    players.set(key, {
      assists: row.assists,
      demolitions: row.demolitions,
      goals: row.goals,
      name: row.name,
      player: row.player
        ? {
            id: row.player.id,
            name: row.player.name,
            nationality: row.player.nationality,
            slug: row.player.slug,
          }
        : null,
      rating: inputs ? rating(inputs) : null,
      saves: row.saves,
      secondsPlayed: inputs ? inputs.seconds : null,
      shots: row.shots,
    });
  }

  return [...players.values()].toSorted((a, b) => a.name.localeCompare(b.name));
};

const toTeam = (
  game: MatchGame,
  replays: readonly MatchGameReplay[],
  side: Side,
  ratings: GameRatings,
) =>
  ({
    goals: goalsOf(replays, side),
    participantId: (side === "blue" ? game.blueParticipant : game.orangeParticipant).id,
    players: teamPlayers(replays, side, ratings),
  }) satisfies MatchGameTeamStats;

type GameKey = Pick<
  TournamentStatsGame,
  "matchId" | "number" | "blueParticipantId" | "orangeParticipantId"
>;

const summarize = (
  { matchId, number, blueParticipantId, orangeParticipantId }: GameKey,
  replays: readonly ReplayScore[],
) =>
  ({
    blueGoals: goalsOf(replays, "blue"),
    blueParticipantId,
    matchId,
    number,
    orangeGoals: goalsOf(replays, "orange"),
    orangeParticipantId,
    playedAt: replays.at(0)?.playedAt?.toISOString() ?? null,
    replays: replays.map((replay) => ({
      ballchasingId: replay.ballchasingId,
      blueGoals: replay.blueGoals,
      orangeGoals: replay.orangeGoals,
      playedAt: replay.playedAt?.toISOString() ?? null,
    })),
  }) satisfies TournamentStatsGame;

const keyOf = (game: MatchGame) =>
  ({
    blueParticipantId: game.blueParticipant.id,
    matchId: game.match.id,
    number: game.number,
    orangeParticipantId: game.orangeParticipant.id,
  }) satisfies GameKey;

const toTournamentGame = (game: MatchGame) => summarize(keyOf(game), replaysOf(game));

const learn = async (em: EntityManager, links: readonly PlayerLink[]) => {
  await mapSequentially(links, async ({ playerId, ...account }) => {
    await em.upsert(
      PlayerPlatformLink,
      { ...account, player: playerId },
      { onConflictAction: "ignore", onConflictFields: ["platform", "platformId"] },
    );
    const kept = await em.findOneOrFail(PlayerPlatformLink, account, { refresh: true });
    await em.nativeUpdate(MatchGamePlayer, { ...account, player: null }, { player: kept.player });
  });
};

const createReplay = (
  em: EntityManager,
  game: MatchGame,
  position: number,
  { players, ...replay }: GameReplayRecord,
) => {
  const row = em.create(MatchGameReplay, { ...replay, game, position });
  const queuedAt = new Date();
  em.create(ReplayAnalysis, {
    attempts: 0,
    availableAt: queuedAt,
    fileStored: false,
    queuedAt,
    replay: row,
    status: "queued",
  });

  for (const { playerId, ...player } of players) {
    em.create(MatchGamePlayer, { ...player, player: playerId, replay: row });
  }
};

const findGame = async (em: EntityManager, tournamentId: string, location: GameLocation) =>
  await em.findOne(
    MatchGame,
    { match: { id: location.matchId, tournament: tournamentId }, number: location.number },
    { populate: ["replays"] },
  );

const exclude = async (em: EntityManager, ballchasingIds: readonly string[]) => {
  await em.upsertMany(
    MatchGameExclusion,
    ballchasingIds.map((ballchasingId) => ({ ballchasingId })),
    { onConflictAction: "ignore", onConflictFields: ["ballchasingId"] },
  );
};

export class MikroOrmGameStatsStore implements GameStatsStore {
  constructor(private readonly em: EntityManager) {}

  async locations(replayIds: string[]) {
    if (replayIds.length === 0) {
      return new Map();
    }

    const rows = await this.em.find(
      MatchGameReplay,
      { ballchasingId: { $in: replayIds } },
      { populate: ["game"] },
    );

    return new Map(
      rows.map((row) => [
        row.ballchasingId,
        { matchId: row.game.match.id, number: row.game.number } satisfies GameLocation,
      ]),
    );
  }

  async excluded(replayIds: string[]) {
    if (replayIds.length === 0) {
      return new Set<string>();
    }

    const rows = await this.em.findAll(MatchGameExclusion, {
      where: { ballchasingId: { $in: replayIds } },
    });

    return new Set(rows.map((row) => row.ballchasingId));
  }

  async withoutRatingInputs(replayIds: string[]) {
    if (replayIds.length === 0) {
      return new Set<string>();
    }

    const rows = await this.em.find(
      MatchGamePlayer,
      { ballchasingStats: null, replay: { ballchasingId: { $in: replayIds } } },
      { fields: ["replay.ballchasingId"] },
    );

    return new Set(rows.map((row) => row.replay.ballchasingId));
  }

  async fillRatingInputs(replayId: string, players: readonly ReplayPlayerStats[]) {
    await this.em.transactional(async (em) => {
      const replay = await em.findOne(MatchGameReplay, { ballchasingId: replayId });

      if (!replay) {
        return;
      }

      await mapSequentially(players, async (player) => {
        await em.nativeUpdate(
          MatchGamePlayer,
          player.platformId === null
            ? { name: player.name, platformId: null, replay }
            : { platform: player.platform, platformId: player.platformId, replay },
          { ballchasingStats: player.ballchasingStats, secondsPlayed: player.secondsPlayed },
        );
      });
    });
  }

  async attachment(replayId: string) {
    const replay = await this.em.findOne(
      MatchGameReplay,
      { ballchasingId: replayId },
      {
        populate: [
          "game.match.tournament",
          "game.blueParticipant.team",
          "game.blueParticipant.players",
          "game.orangeParticipant.team",
          "game.orangeParticipant.players",
        ],
      },
    );

    const game = replay?.game;

    return game
      ? ({
          matchId: game.match.id,
          number: game.number,
          teams: [nameOf(game.blueParticipant), nameOf(game.orangeParticipant)],
          tournamentName: game.match.tournament.name,
        } satisfies GameAttachment)
      : null;
  }

  async links(accounts: PlatformAccount[]) {
    if (accounts.length === 0) {
      return [];
    }

    const rows = await this.em.findAll(PlayerPlatformLink, { where: { $or: accounts } });

    return rows.map(toLink);
  }

  async save(game: GameRecord) {
    return (await this.em.transactional(async (em) => {
      await em.nativeDelete(MatchGameExclusion, {
        ballchasingId: { $in: game.replays.map((replay) => replay.ballchasingId) },
      });
      await learn(em, game.learnedLinks);

      const row = em.create(MatchGame, {
        blueParticipant: game.blueParticipantId,
        createdAt: new Date(),
        match: game.matchId,
        number: game.number,
        orangeParticipant: game.orangeParticipantId,
      });

      for (const [index, replay] of game.replays.entries()) {
        createReplay(em, row, index + 1, replay);
      }

      return summarize(game, game.replays);
    })) satisfies TournamentStatsGame;
  }

  async appendReplay(
    tournamentId: string,
    location: GameLocation,
    { replay, learnedLinks }: ReplayAppend,
  ) {
    return (await this.em.transactional(async (em) => {
      const game = await findGame(em, tournamentId, location);

      if (!game) {
        return null;
      }

      await em.nativeDelete(MatchGameExclusion, { ballchasingId: replay.ballchasingId });
      await learn(em, learnedLinks);

      const replays = replaysOf(game);
      createReplay(em, game, (replays.at(-1)?.position ?? 0) + 1, replay);

      return summarize(keyOf(game), [...replays, replay]);
    })) satisfies TournamentStatsGame | null;
  }

  async game(tournamentId: string, location: GameLocation) {
    const game = await findGame(this.em, tournamentId, location);

    return game ? toTournamentGame(game) : null;
  }

  async byMatch(matchId: string) {
    const games = await this.em.find(
      MatchGame,
      { match: matchId },
      { orderBy: { number: "ASC" }, populate: ["replays.players.player"] },
    );

    const ratings = await this.matchRatings(matchId);

    return games.map((game) => {
      const replays = replaysOf(game);
      const gameRatings = ratings.get(game.id) ?? new Map<string, RatingInputs>();

      return {
        ballchasingIds: replays.map((replay) => replay.ballchasingId),
        number: game.number,
        playedAt: replays.at(0)?.playedAt?.toISOString() ?? null,
        teams: [
          toTeam(game, replays, "blue", gameRatings),
          toTeam(game, replays, "orange", gameRatings),
        ],
      };
    }) satisfies MatchGameStats[];
  }

  private async matchRatings(matchId: string) {
    const events = eventOfMatch(matchId);

    const rows = matchRatingRows.parse(
      await this.em.getConnection().execute(
        `with ${teamStrength(events)}
        select r.game_id, p.side, p.platform, coalesce(p.platform_id, p.name) as account,
          count(*) - count(*) ${RATED} as unrated, ${RATING_COLUMNS}
        ${STATS_FROM}
        ${OPPONENT_STRENGTH}
        where g.match_id = ?
        group by r.game_id, p.side, p.platform, account`,
        [...events.params, matchId],
      ),
    );

    const ratings = new Map<string, Map<string, RatingInputs>>();

    for (const row of rows) {
      if (row.unrated > 0) {
        continue;
      }

      const game = ratings.get(row.game_id) ?? new Map<string, RatingInputs>();
      game.set(accountKey(row.side, row.platform, row.account), toRatingInputs(row));
      ratings.set(row.game_id, game);
    }

    return ratings;
  }

  async inTournament(tournamentId: string) {
    const games = await this.em.find(
      MatchGame,
      { match: { tournament: tournamentId } },
      { orderBy: { number: "ASC" }, populate: ["replays"] },
    );

    return games.map(toTournamentGame) satisfies TournamentStatsGame[];
  }

  async playerStats(scope: StatsScope) {
    const { events, filter, minGames, params } = scopeFilter(scope);
    const connection = this.em.getConnection();

    const { groups, regular } = regularPlayers(minGames.per);

    const [summarized, tallied] = await Promise.all([
      connection.execute(
        `select count(distinct r.game_id) as games,
          count(distinct case when p.player_id is null
            then p.platform || ':' || coalesce(p.platform_id, p.name) end) as unlinked_accounts
        ${STATS_FROM} where ${filter}`,
        params,
      ),
      connection.execute(
        `with ${teamStrength(events)}
        select pl.id as player_id, pl.name as player_name, pl.slug as player_slug,
          pl.nationality as player_nationality, ${TEAM_COLUMNS},
          ct.name as current_team_name, ct.slug as current_team_slug,
          ct.image_url as current_team_image_url,
          ct.dark_mode_image_url as current_team_dark_mode_image_url,
          ct.logo_light_url as current_team_logo_light_url,
          ct.logo_dark_url as current_team_logo_dark_url,
          tally.*
        from (
          select p.player_id as tallied_player_id, part.team_id as tallied_team_id,
            ${LINEUP} as lineup_id, grouping(part.team_id) = 1 as overall,
            max(case when grouping(part.team_id) = 1 then count(distinct r.game_id) end)
              over (partition by p.player_id) as player_games,
            count(distinct r.game_id) as games,
            sum(p.goals) as goals, sum(p.assists) as assists, sum(p.saves) as saves,
            sum(p.shots) as shots, sum(p.demolitions) as demolitions,
            sum(case when p.side = 'blue' then r.blue_goals else r.orange_goals end) as team_goals,
            ${RATING_COLUMNS},
            max(${PLAYED_ON}) as last_played_at
          ${STATS_FROM}
          ${OPPONENT_STRENGTH}
          where ${filter}
          group by ${groups}
        ) tally
        join player pl on pl.id = tally.tallied_player_id
        left join team tm on tm.id = tally.tallied_team_id
        left join team ct on ct.id = pl.team_id
        where not tally.overall and ${regular}
        order by pl.id, tm.id, tally.lineup_id`,
        [...(events?.params ?? []), ...params, minGames.count],
      ),
    ]);

    const [summary] = summaryRows.parse(summarized);
    const rows = tallyRows.parse(tallied);

    const lineups = await this.lineupNames(
      rows.flatMap(({ lineup_id }) => (lineup_id === null ? [] : [lineup_id])),
    );

    return {
      games: summary?.games ?? 0,
      tallies: rows.map((row) => ({
        games: row.games,
        lastPlayedAt: row.last_played_at,
        player: {
          currentTeam:
            row.current_team_name === null || row.current_team_slug === null
              ? null
              : {
                  darkModeImageUrl: row.current_team_dark_mode_image_url,
                  imageUrl: row.current_team_image_url,
                  logoDarkUrl: row.current_team_logo_dark_url,
                  logoLightUrl: row.current_team_logo_light_url,
                  name: row.current_team_name,
                  slug: row.current_team_slug,
                },
          id: row.player_id,
          name: row.player_name,
          nationality: row.player_nationality,
          slug: row.player_slug,
        },
        rating: toRatingInputs(row),
        team: toStatsTeam(row, lineups),
        teamGoals: row.team_goals,
        totals: {
          assists: row.assists,
          demolitions: row.demolitions,
          goals: row.goals,
          saves: row.saves,
          shots: row.shots,
        },
      })),
      unlinkedAccounts: summary?.unlinked_accounts ?? 0,
    } satisfies PlayerStatsSummary;
  }

  async matchHeatmaps(matchId: string) {
    const rows = matchHeatmapRows.parse(
      await this.em.getConnection().execute(
        `select g.number as game_number, p.side, p.name, p.platform, p.platform_id,
          p.heatmap, pl.id as player_id, pl.name as player_name,
          pl.slug as player_slug
        from match_game_player p
        join match_game_replay r on r.id = p.replay_id
        join match_game g on g.id = r.game_id
        left join player pl on pl.id = p.player_id
        where g.match_id = ? and p.heatmap is not null
        order by g.number, p.side, p.name, r.position`,
        [matchId],
      ),
    );

    return rows.map((row) => ({
      cells: row.heatmap,
      gameNumber: row.game_number,
      name: row.name,
      platform: row.platform,
      platformId: row.platform_id,
      player:
        row.player_id === null || row.player_name === null || row.player_slug === null
          ? null
          : { id: row.player_id, name: row.player_name, slug: row.player_slug },
      side: row.side,
    }));
  }

  async playerHeatmaps(playerId: string, scope: HeatmapScope) {
    const { filter, params } = heatmapScopeFilter(scope);

    const rows = playerHeatmapRows.parse(
      await this.em.getConnection().execute(
        `select r.game_id, p.heatmap
        ${STATS_FROM}
        where p.player_id = ? and p.heatmap is not null
          and ${filter}`,
        [playerId, ...params],
      ),
    );

    return rows.map((row) => ({
      cells: row.heatmap,
      gameId: row.game_id,
    }));
  }

  async playerEvents(playerId: string, selection: StatsSelection) {
    const { filter, params } = redistributableIn(selection);
    const events = eventsOfPlayer(playerId);

    const rows = eventTallyRows.parse(
      await this.em.getConnection().execute(
        `with ${teamStrength(events)}
        select e.id as event_id, e.name as event_name, e.slug as event_slug,
          ${TEAM_COLUMNS},
          case when tm.id is null then part.id end as lineup_id,
          count(distinct r.game_id) as games,
          sum(p.goals) as goals, sum(p.assists) as assists, sum(p.saves) as saves,
          sum(p.shots) as shots, sum(p.demolitions) as demolitions,
          sum(case when p.side = 'blue' then r.blue_goals else r.orange_goals end) as team_goals,
          ${RATING_COLUMNS},
          max(${PLAYED_ON}) as last_played_at
        ${STATS_FROM}
        ${OPPONENT_STRENGTH}
        join tournament_event e on e.id = t.event_id
        left join team tm on tm.id = part.team_id
        where p.player_id = ? and ${filter}
        group by e.id, tm.id, lineup_id
        order by e.id, tm.id, lineup_id`,
        [...events.params, playerId, ...params],
      ),
    );

    const lineups = await this.lineupNames(
      rows.flatMap(({ lineup_id }) => (lineup_id === null ? [] : [lineup_id])),
    );

    return rows.map((row) => ({
      event: { id: row.event_id, name: row.event_name, slug: row.event_slug },
      games: row.games,
      lastPlayedAt: row.last_played_at,
      rating: toRatingInputs(row),
      team: toStatsTeam(row, lineups),
      teamGoals: row.team_goals,
      totals: {
        assists: row.assists,
        demolitions: row.demolitions,
        goals: row.goals,
        saves: row.saves,
        shots: row.shots,
      },
    })) satisfies PlayerEventTally[];
  }

  private async lineupNames(ids: string[]) {
    const lineups =
      ids.length === 0
        ? []
        : await this.em.find(
            TournamentParticipant,
            { id: { $in: ids } },
            { populate: ["players", "team"] },
          );

    return new Map(lineups.map((participant) => [participant.id, nameOf(participant)]));
  }

  async remove(tournamentId: string, location: GameLocation) {
    return (await this.em.transactional(async (em) => {
      const game = await findGame(em, tournamentId, location);

      if (!game) {
        return null;
      }

      const removed = toTournamentGame(game);
      await em.nativeDelete(MatchGame, { id: game.id });
      await exclude(
        em,
        removed.replays.map((replay) => replay.ballchasingId),
      );

      return removed;
    })) satisfies TournamentStatsGame | null;
  }

  async removeReplay(tournamentId: string, location: GameLocation, replayId: string) {
    return (await this.em.transactional(async (em) => {
      const game = await findGame(em, tournamentId, location);
      const replays = game ? replaysOf(game) : [];
      const replay = replays.find((candidate) => candidate.ballchasingId === replayId);

      if (!game || !replay) {
        return null;
      }

      await em.nativeDelete(MatchGameReplay, { id: replay.id });
      await exclude(em, [replayId]);

      return summarize(
        keyOf(game),
        replays.filter((kept) => kept !== replay),
      );
    })) satisfies TournamentStatsGame | null;
  }
}
