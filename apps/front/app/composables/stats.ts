import {
  OVERALL_STATS_MIN_GAMES,
  RECORD_VENUES,
  STATS_FIRST_YEAR,
  STATS_ROLLING_PERIODS,
  TOURNAMENT_FORMATS,
} from "@sarpbc/types";
import { isoDay, parseIsoDay } from "@sarpbc/utils";
import type { MaybeRefOrGetter } from "vue";
import type {
  MatchHeatmaps,
  PlayerHeatmap,
  StatsFilter,
  StatsPeriod,
  TournamentPlayerStatsResponse,
} from "@sarpbc/types";

const ALL = "all";

const CUSTOM_DATES = "custom";

const LEADERBOARD_MIN_GAMES = [1, 5, OVERALL_STATS_MIN_GAMES, 25, 50, 100, 200] as const;

export const statsFilterQuery = (filter: StatsFilter) => ({
  format: filter.format ?? undefined,
  opponent: filter.opponent ?? undefined,
  period: filter.period,
  since: filter.since ?? undefined,
  team: filter.team ?? undefined,
  until: filter.until ?? undefined,
  venue: filter.venue ?? undefined,
});

/** The search string that opens a player's stats with a leaderboard's filter, empty on its defaults. */
export const playerStatsSearch = (filter: StatsFilter, defaultPeriod: StatsPeriod) => {
  const { format, venue, opponent, since, until } = filter;

  const filtered = [format, venue, opponent, since, until].some((value) => value !== null);

  const period =
    filter.period === ALL || (filter.period === defaultPeriod && !filtered) ? null : filter.period;

  const params = Object.entries({ format, opponent, period, since, until, venue }).flatMap(
    ([name, value]) => (value === null ? [] : [[name, String(value)]]),
  );

  return params.length === 0 ? "" : `?${new URLSearchParams(params).toString()}`;
};

export const statsFilterKey = ({
  period,
  since,
  until,
  format,
  venue,
  team,
  opponent,
}: StatsFilter) => JSON.stringify([period, since, until, format, venue, team, opponent]);

/** The overall leaderboard, with only the latest team each player played for under the filter. */
export const getPlayerStatsLeaderboard = async (filter: StatsFilter, minGames: number) => {
  const stats = await apiFetch<TournamentPlayerStatsResponse>("/stats/players", {
    query: { ...statsFilterQuery(filter), minGames },
  });

  return {
    ...stats,
    players: stats.players.map((row) => ({ ...row, teams: row.teams.slice(0, 1) })),
  } satisfies TournamentPlayerStatsResponse;
};

const parseStatsPeriod = (value: string, defaultPeriod: StatsPeriod, currentYear: number) => {
  const rolling = STATS_ROLLING_PERIODS.find((period) => period === value);

  if (rolling) {
    return rolling satisfies StatsPeriod;
  }

  const year = /^\d{4}$/u.test(value) ? Number(value) : Number.NaN;

  return (
    year >= STATS_FIRST_YEAR && year <= currentYear ? year : defaultPeriod
  ) satisfies StatsPeriod;
};

const parseStatsDay = (value: string) =>
  value >= `${STATS_FIRST_YEAR}` && parseIsoDay(value) !== null ? value : null;

export type StatsQuery = Partial<Record<keyof StatsFilter | "minGames", string | undefined>>;

export interface StatsControl {
  id: keyof StatsQuery;
  label: string;
  options: { label: string; value: string }[];
  selected: string;
  choose: (value: string) => Promise<void>;
}

/** A control kept in the filter menu: `active` names its choice outside the menu, `null` on the default. */
export interface StatsMenuControl extends StatsControl {
  active: string | null;
}

const useReplaceStatsQuery = () => {
  const route = useRoute();
  const router = useRouter();

  return async (query: StatsQuery) => {
    await router.replace({ query: { ...route.query, ...query } });
  };
};

const exposeStatsControl = (control: () => StatsControl) => {
  usePageOptionAgentTool({
    choose: async (value: string) => {
      await control().choose(value);
    },
    control: () => control().label,
    current: () => control().selected,
    options: () => control().options,
  });
};

/** The stats filter held in the page's query: `defaultPeriod` and every game by default. */
export const useStatsFilter = (defaultPeriod: StatsPeriod) => {
  const route = useRoute();
  const { t } = useI18n();
  const update = useReplaceStatsQuery();

  const currentYear = new Date().getUTCFullYear();

  const filter = computed<StatsFilter>(() => {
    const format = routeQueryString(route.query.format);
    const venue = routeQueryString(route.query.venue);
    const since = parseStatsDay(routeQueryString(route.query.since));
    const until = parseStatsDay(routeQueryString(route.query.until));

    return {
      format: TOURNAMENT_FORMATS.find((option) => option === format) ?? null,
      opponent: routeQueryString(route.query.opponent) || null,
      period:
        since === null && until === null
          ? parseStatsPeriod(routeQueryString(route.query.period), defaultPeriod, currentYear)
          : ALL,
      since,
      team: routeQueryString(route.query.team) || null,
      until,
      venue: RECORD_VENUES.find((option) => option === venue) ?? null,
    };
  });

  const hasCustomDates = computed(() => filter.value.since !== null || filter.value.until !== null);

  const choosePeriod = async (value: string) => {
    await update(
      value === CUSTOM_DATES
        ? {
            period: undefined,
            since: `${currentYear}-01-01`,
            until: isoDay(new Date()),
          }
        : {
            period: value === String(defaultPeriod) ? undefined : value,
            since: undefined,
            until: undefined,
          },
    );
  };

  const controls = computed<{
    format: StatsMenuControl;
    period: StatsControl;
    venue: StatsControl;
  }>(() => ({
    format: {
      active: filter.value.format,
      choose: async (value) => {
        await update({ format: value === ALL ? undefined : value });
      },
      id: "format",
      label: t("common.statsFormat.label"),
      options: [
        { label: t("common.statsFormat.all"), value: ALL },
        ...TOURNAMENT_FORMATS.map((format) => ({ label: format, value: format })),
      ],
      selected: filter.value.format ?? ALL,
    },
    period: {
      choose: choosePeriod,
      id: "period",
      label: t("common.statsPeriod.label"),
      options: [
        { label: t("common.statsPeriod.all"), value: ALL },
        { label: t("common.statsPeriod.last3Months"), value: "last-3-months" },
        { label: t("common.statsPeriod.custom"), value: CUSTOM_DATES },
        ...Array.from({ length: currentYear - STATS_FIRST_YEAR + 1 }, (_, index) => {
          const year = String(currentYear - index);

          return { label: year, value: year };
        }),
      ],
      selected: hasCustomDates.value ? CUSTOM_DATES : String(filter.value.period),
    },
    venue: {
      choose: async (value) => {
        await update({ venue: value === ALL ? undefined : value });
      },
      id: "venue",
      label: t("common.statsVenue.label"),
      options: [
        { label: t("common.statsVenue.all"), value: ALL },
        ...RECORD_VENUES.map((venue) => ({ label: t(`common.statsVenue.${venue}`), value: venue })),
      ],
      selected: filter.value.venue ?? ALL,
    },
  }));

  exposeStatsControl(() => controls.value.period);
  exposeStatsControl(() => controls.value.format);
  exposeStatsControl(() => controls.value.venue);

  return { controls, filter, hasCustomDates, update };
};

/** The fewest games a leaderboard row needs, held in the `minGames` query. */
export const useStatsMinGames = () => {
  const route = useRoute();
  const { t } = useI18n();
  const update = useReplaceStatsQuery();

  const minGames = computed(() => {
    const requested = Number(routeQueryString(route.query.minGames));

    return LEADERBOARD_MIN_GAMES.find((option) => option === requested) ?? OVERALL_STATS_MIN_GAMES;
  });

  const control = computed<StatsMenuControl>(() => ({
    active:
      minGames.value === OVERALL_STATS_MIN_GAMES
        ? null
        : t("common.statsMinGames.active", { count: minGames.value }),
    choose: async (value) => {
      await update({ minGames: value === String(OVERALL_STATS_MIN_GAMES) ? undefined : value });
    },
    id: "minGames",
    label: t("common.statsMinGames.label"),
    options: LEADERBOARD_MIN_GAMES.map((option) => ({
      label: `${option}+`,
      value: String(option),
    })),
    selected: String(minGames.value),
  }));

  exposeStatsControl(() => control.value);

  return { control, minGames };
};

/** The name of the team a filter points to, `null` without a team and while it loads. */
export const useStatsTeamName = (slug: MaybeRefOrGetter<string | null>) => {
  const { data: team, status } = useLazyAsyncData(
    () => `stats-team-${toValue(slug)}`,
    async () => {
      const value = toValue(slug);

      return value === null ? null : await getTeamFromSlug(value);
    },
    { default: () => null },
  );

  return computed(() => (status.value === "pending" ? null : (team.value?.name ?? toValue(slug))));
};

export const getMatchHeatmaps = async (matchId: string) =>
  await apiFetch<MatchHeatmaps>(`/matches/${matchId}/heatmaps`);

export const getPlayerHeatmap = async (playerId: string, scope: PlayerHeatmapScope) =>
  await apiFetch<PlayerHeatmap>(`/player/${playerId}/heatmap`, {
    query: heatmapScopeQuery(scope),
  });
