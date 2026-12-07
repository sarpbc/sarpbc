import { STATS_FIRST_YEAR, STATS_ROLLING_PERIODS } from "@sarpbc/types";
import type { StatsPeriod, TournamentPlayerStatsResponse } from "@sarpbc/types";

export const getPlayerStatsLeaderboard = async (period: StatsPeriod) =>
  await apiFetch<TournamentPlayerStatsResponse>("/stats/players", { query: { period } });

const parseStatsPeriod = (value: string, currentYear: number): StatsPeriod => {
  const rolling = STATS_ROLLING_PERIODS.find((period) => period === value);

  if (rolling) {
    return rolling;
  }

  const year = /^\d{4}$/u.test(value) ? Number(value) : Number.NaN;

  return year >= STATS_FIRST_YEAR && year <= currentYear ? year : currentYear;
};

/** The stats period chosen in the `period` query, the current year by default. */
export const useStatsPeriod = () => {
  const route = useRoute();
  const router = useRouter();
  const { t } = useI18n();

  const currentYear = new Date().getUTCFullYear();

  const period = computed(() =>
    parseStatsPeriod(routeQueryString(route.query.period), currentYear),
  );

  const selected = computed(() => String(period.value));

  const options = computed(() => [
    { label: t("common.statsPeriod.all"), value: "all" },
    { label: t("common.statsPeriod.last3Months"), value: "last-3-months" },
    ...Array.from({ length: currentYear - STATS_FIRST_YEAR + 1 }, (_, index) => {
      const year = String(currentYear - index);

      return { label: year, value: year };
    }),
  ]);

  const setPeriod = async (value: string) => {
    await router.replace({
      query: { ...route.query, period: value === String(currentYear) ? undefined : value },
    });
  };

  usePageOptionAgentTool({
    choose: setPeriod,
    control: () => t("common.statsPeriod.label"),
    current: selected,
    options,
  });

  return { options, period, selected, setPeriod };
};
