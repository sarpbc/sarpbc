import {
  RECORD_VENUES,
  STATS_FIRST_YEAR,
  STATS_ROLLING_PERIODS,
  TOURNAMENT_FORMATS,
} from "@sarpbc/types";
import type {
  MatchHeatmaps,
  PlayerHeatmap,
  StatsFilter,
  StatsPeriod,
  TournamentPlayerStatsResponse,
} from "@sarpbc/types";

const ALL = "all";

export const statsFilterQuery = ({ period, format, venue }: StatsFilter) => ({
  format: format ?? undefined,
  period,
  venue: venue ?? undefined,
});

export const statsFilterKey = ({ period, format, venue }: StatsFilter) =>
  `${period}-${format ?? ALL}-${venue ?? ALL}`;

/** The overall leaderboard, without each player's team history: the leaderboard shows only the current team. */
export const getPlayerStatsLeaderboard = async (filter: StatsFilter) => {
  const stats = await apiFetch<TournamentPlayerStatsResponse>("/stats/players", {
    query: statsFilterQuery(filter),
  });

  return {
    ...stats,
    players: stats.players.map((row) => ({ ...row, teams: [] })),
  } satisfies TournamentPlayerStatsResponse;
};

const parseStatsPeriod = (value: string, currentYear: number): StatsPeriod => {
  const rolling = STATS_ROLLING_PERIODS.find((period) => period === value);

  if (rolling) {
    return rolling;
  }

  const year = /^\d{4}$/u.test(value) ? Number(value) : Number.NaN;

  return year >= STATS_FIRST_YEAR && year <= currentYear ? year : currentYear;
};

/**
 * The stats filter chosen in the `period`, `format` and `venue` queries: the current year,
 * every format and every venue by default.
 */
export const useStatsFilter = () => {
  const route = useRoute();
  const router = useRouter();
  const { t } = useI18n();

  const currentYear = new Date().getUTCFullYear();

  const filter = computed<StatsFilter>(() => {
    const format = routeQueryString(route.query.format);
    const venue = routeQueryString(route.query.venue);

    return {
      format: TOURNAMENT_FORMATS.find((option) => option === format) ?? null,
      period: parseStatsPeriod(routeQueryString(route.query.period), currentYear),
      venue: RECORD_VENUES.find((option) => option === venue) ?? null,
    };
  });

  const replaceQuery = async (key: keyof StatsFilter, value: string | undefined) => {
    await router.replace({ query: { ...route.query, [key]: value } });
  };

  const fields = [
    computed(() => ({
      choose: async (value: string) => {
        await replaceQuery("period", value === String(currentYear) ? undefined : value);
      },
      id: "period",
      label: t("common.statsPeriod.label"),
      options: [
        { label: t("common.statsPeriod.all"), value: ALL },
        { label: t("common.statsPeriod.last3Months"), value: "last-3-months" },
        ...Array.from({ length: currentYear - STATS_FIRST_YEAR + 1 }, (_, index) => {
          const year = String(currentYear - index);

          return { label: year, value: year };
        }),
      ],
      selected: String(filter.value.period),
    })),
    computed(() => ({
      choose: async (value: string) => {
        await replaceQuery("format", value === ALL ? undefined : value);
      },
      id: "format",
      label: t("common.statsFormat.label"),
      options: [
        { label: t("common.statsFormat.all"), value: ALL },
        ...TOURNAMENT_FORMATS.map((format) => ({ label: format, value: format })),
      ],
      selected: filter.value.format ?? ALL,
    })),
    computed(() => ({
      choose: async (value: string) => {
        await replaceQuery("venue", value === ALL ? undefined : value);
      },
      id: "venue",
      label: t("common.statsVenue.label"),
      options: [
        { label: t("common.statsVenue.all"), value: ALL },
        ...RECORD_VENUES.map((venue) => ({ label: t(`common.statsVenue.${venue}`), value: venue })),
      ],
      selected: filter.value.venue ?? ALL,
    })),
  ];

  for (const control of fields) {
    usePageOptionAgentTool({
      choose: async (value: string) => {
        await control.value.choose(value);
      },
      control: () => control.value.label,
      current: () => control.value.selected,
      options: () => control.value.options,
    });
  }

  return { controls: computed(() => fields.map((field) => field.value)), filter };
};

export const getMatchHeatmaps = async (matchId: string) =>
  await apiFetch<MatchHeatmaps>(`/matches/${matchId}/heatmaps`);

export const getPlayerHeatmap = async (playerId: string, scope: PlayerHeatmapScope) =>
  await apiFetch<PlayerHeatmap>(`/player/${playerId}/heatmap`, {
    query: heatmapScopeQuery(scope),
  });
