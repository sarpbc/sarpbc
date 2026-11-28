<script lang="ts" setup>
import * as z from "zod";
import { OPEN_ERA_START, STATS_ERAS } from "@sarpbc/types";
import type { CareerStint, PlayerCareer, StatsEra } from "@sarpbc/types";
import { playerPath, teamPath, tournamentStagePath } from "@sarpbc/utils";

definePageMeta({ key: (route) => route.fullPath });

type Side = "a" | "b";

interface SummaryRow {
  key: string;
  label: string;
  a: string;
  b: string;
  leader: Side | "tie" | null;
}

interface CareerItem {
  key: string;
  label: string;
  meta: string;
  to?: string;
}

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const localePath = useLocalePath();
const { setPageSeo } = useSarpbcSeo();
const { formatAmount } = usePrizeFormat();
const { awardTypeLabel, seasonAwardTypeLabel } = usePlayerAwardLabels();

const slugA = routeQueryString(route.query.a);
const slugB = routeQueryString(route.query.b);

const ALL_ERAS = "all";

const isEra = (value: string): value is StatsEra => STATS_ERAS.some((era) => era === value);

const eraQuery = routeQueryString(route.query.era);
const era = isEra(eraQuery) ? eraQuery : null;

const loadPlayer = async (slug: string) => (slug ? getPlayerFromSlug(slug) : null);

const [
  { data: playerA, error: playerAError, refresh: refreshPlayerA },
  { data: playerB, error: playerBError, refresh: refreshPlayerB },
] = await Promise.all([
  useAsyncData(`player-compare-a-${slugA}`, () => loadPlayer(slugA), {
    default: () => null,
  }),
  useAsyncData(`player-compare-b-${slugB}`, () => loadPlayer(slugB), {
    default: () => null,
  }),
]);

const playerLoadFailed = computed(() => Boolean(playerAError.value || playerBError.value));

const unknownSlugs = computed(() =>
  playerLoadFailed.value
    ? []
    : [...(slugA && !playerA.value ? [slugA] : []), ...(slugB && !playerB.value ? [slugB] : [])],
);

const samePlayer = computed(
  () => Boolean(playerA.value && playerB.value) && playerA.value?.id === playerB.value?.id,
);

if (unknownSlugs.value.length > 0) {
  setResponseStatus(404);
}

const pair = computed(() =>
  playerA.value && playerB.value && !samePlayer.value
    ? { a: playerA.value.slug, b: playerB.value.slug }
    : null,
);

const {
  data: comparison,
  status: comparisonStatus,
  error: comparisonError,
  refresh: refreshComparison,
} = await useAsyncData(
  `player-compare-${pair.value?.a ?? ""}-${pair.value?.b ?? ""}-${era ?? ALL_ERAS}`,
  async () => {
    const current = pair.value;

    return current ? getPlayerComparison(current.a, current.b, era) : null;
  },
  { default: () => null },
);

const selectPlayer = (side: Side, slug: string) => {
  router.replace({ query: { ...route.query, [side]: slug } });
};

const eraOptions = computed(() => [
  { label: t("page.player.compare.era.all"), value: ALL_ERAS },
  { label: t("page.player.compare.era.open"), value: "open" },
  { label: t("page.player.compare.era.preOpen"), value: "pre-open" },
]);

const openEraStart = computed(() =>
  new Intl.DateTimeFormat(locale.value, { month: "long", timeZone: "UTC", year: "numeric" }).format(
    new Date(OPEN_ERA_START),
  ),
);

const selectEra = (value: string) => {
  router.replace({ query: { ...route.query, era: isEra(value) ? value : undefined } });
};

useAgentTool(
  defineAgentTool({
    annotations: { readOnlyHint: true },
    description:
      "Compare the careers of two Rocket League players side by side: titles, earnings, teams and matches. Use when the user asks how two players stack up; find their slugs with search_teams_and_players.",
    input: z.object({
      era: z
        .enum(STATS_ERAS)
        .optional()
        .describe(
          "Narrows the comparison to the Open era (since August 2020) or to the games before it.",
        ),
      first: z.string().trim().min(1).describe("The slug of the first player."),
      second: z.string().trim().min(1).describe("The slug of the second player."),
    }),
    name: "compare_players",
  }),
  {
    execute: async ({ first, second, era: chosenEra }) => {
      await router.replace({ query: { a: first, b: second, era: chosenEra } });
    },
  },
);

const retryPlayers = () => {
  refreshPlayerA();
  refreshPlayerB();
};

const numberFormat = computed(() => new Intl.NumberFormat(locale.value));
const yearFormat = computed(() => new Intl.DateTimeFormat(locale.value, { year: "numeric" }));

const leaderOf = (a: number, b: number) => {
  if (a === b) {
    return "tie" as const;
  }

  return a > b ? ("a" as const) : ("b" as const);
};

const countRow = (key: string, label: string, a: number, b: number, compared: boolean) => ({
  a: numberFormat.value.format(a),
  b: numberFormat.value.format(b),
  key,
  label,
  leader: compared ? leaderOf(a, b) : null,
});

const awardCount = (career: PlayerCareer) => career.awards.length + career.seasonAwards.length;

const teamCount = (career: PlayerCareer) => new Set(career.teams.map(({ team }) => team.id)).size;

const earningsRows = (a: PlayerCareer, b: PlayerCareer) => {
  const currencies = [
    ...new Set([...a.earnings.totals, ...b.earnings.totals].map(({ currency }) => currency)),
  ].toSorted();

  if (currencies.length === 0) {
    return [
      {
        a: "—",
        b: "—",
        key: "earnings",
        label: t("page.player.compare.rows.earnings"),
        leader: null,
      },
    ];
  }

  return currencies.map((currency) => {
    const amountA = a.earnings.totals.find((total) => total.currency === currency)?.amount ?? 0;
    const amountB = b.earnings.totals.find((total) => total.currency === currency)?.amount ?? 0;

    return {
      a: formatAmount(amountA, currency),
      b: formatAmount(amountB, currency),
      key: `earnings-${currency}`,
      label:
        currencies.length > 1
          ? t("page.player.compare.rows.earningsIn", { currency })
          : t("page.player.compare.rows.earnings"),
      leader: leaderOf(amountA, amountB),
    };
  });
};

const summaryRows = computed<SummaryRow[]>(() => {
  const current = comparison.value;

  if (!current) {
    return [];
  }

  const { a, b, headToHead } = current;

  return [
    countRow(
      "titles",
      t("page.player.compare.rows.titles"),
      a.titles.length,
      b.titles.length,
      true,
    ),
    countRow(
      "seriesWon",
      t("page.player.compare.rows.seriesWon"),
      a.series.wins,
      b.series.wins,
      true,
    ),
    countRow(
      "seriesLost",
      t("page.player.compare.rows.seriesLost"),
      a.series.losses,
      b.series.losses,
      false,
    ),
    countRow(
      "headToHead",
      t("page.player.compare.rows.headToHead"),
      headToHead.a,
      headToHead.b,
      true,
    ),
    ...earningsRows(a, b),
    countRow("awards", t("page.player.compare.rows.awards"), awardCount(a), awardCount(b), true),
    countRow("teams", t("page.player.compare.rows.teams"), teamCount(a), teamCount(b), false),
  ];
});

const valueClass = (row: SummaryRow, side: Side) => {
  if (row.leader === null) {
    return "text-default";
  }

  if (row.leader === "tie") {
    return "text-toned";
  }

  return row.leader === side ? "font-medium text-highlighted" : "text-muted";
};

const yearOf = (value: string | null) => (value ? yearFormat.value.format(new Date(value)) : null);

const stintRange = (stint: CareerStint) => {
  const start = yearOf(stint.startDate) ?? "";
  const end = yearOf(stint.endDate) ?? t("page.player.compare.present");

  return start === end ? start : `${start} – ${end}`;
};

const titleItems = (career: PlayerCareer) =>
  career.titles.map((title) => ({
    key: title.id,
    label: title.event.name,
    meta: yearOf(title.endAt) ?? "",
    to: localePath(tournamentStagePath(title.event.slug, title.slug)),
  }));

const awardItems = (career: PlayerCareer) => [
  ...career.seasonAwards.map<CareerItem>((award) => ({
    key: award.id,
    label: seasonAwardTypeLabel(award.awardType),
    meta: [award.season.name, award.region].filter(Boolean).join(" · "),
  })),
  ...career.awards.map<CareerItem>((award) => ({
    key: award.id,
    label: awardTypeLabel(award.awardType),
    meta: award.tournament.event.name,
    to: localePath(tournamentStagePath(award.tournament.event.slug, award.tournament.slug)),
  })),
];

const teamItems = (career: PlayerCareer) =>
  career.teams.map((stint) => ({
    key: `${stint.team.id}-${stint.startDate}`,
    label: stint.team.name,
    meta:
      stint.role === "active"
        ? stintRange(stint)
        : `${t(`common.contractRole.${stint.role}`)} · ${stintRange(stint)}`,
    to: localePath(teamPath(stint.team.slug)),
  }));

const detailSections = computed(() => {
  const current = comparison.value;

  if (!current) {
    return [];
  }

  return [
    {
      a: titleItems(current.a),
      b: titleItems(current.b),
      empty: t("page.player.compare.empty.titles"),
      key: "titles",
      title: t("page.player.compare.sections.titles"),
    },
    {
      a: awardItems(current.a),
      b: awardItems(current.b),
      empty: t("page.player.compare.empty.awards"),
      key: "awards",
      title: t("page.player.compare.sections.awards"),
    },
    {
      a: teamItems(current.a),
      b: teamItems(current.b),
      empty: t("page.player.compare.empty.teams"),
      key: "teams",
      title: t("page.player.compare.sections.teams"),
    },
  ];
});

const sides = computed(() => [
  {
    label: t("page.player.compare.firstPlayer"),
    other: playerB.value,
    player: playerA.value,
    side: "a" as const,
  },
  {
    label: t("page.player.compare.secondPlayer"),
    other: playerA.value,
    player: playerB.value,
    side: "b" as const,
  },
]);

setPageSeo({
  description: t("page.player.compare.seoDescription"),
  noIndex: true,
  title:
    playerA.value && playerB.value && !samePlayer.value
      ? t("page.player.compare.seoTitleWithNames", { a: playerA.value.name, b: playerB.value.name })
      : t("page.player.compare.seoTitle"),
});
</script>

<template>
  <HubPageBody>
    <div class="flex w-full min-w-0 flex-col gap-8">
      <HubCrossCard class="w-full min-w-0">
        <div class="flex w-full min-w-0 flex-col gap-4 p-6">
          <div class="flex flex-col gap-1">
            <h1 class="text-xl font-medium text-highlighted">
              {{ t("page.player.compare.title") }}
            </h1>
            <p class="text-sm text-muted">{{ t("page.player.compare.intro") }}</p>
          </div>
          <div class="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div v-for="entry in sides" :key="entry.side" class="flex min-w-0 flex-col gap-3">
              <PlayerComparePicker
                :player="entry.player"
                :label="entry.label"
                :excluded-slug="entry.other?.slug ?? null"
                @select="selectPlayer(entry.side, $event)"
              />
              <SLink
                v-if="entry.player"
                :to="$localePath(playerPath(entry.player.slug))"
                class="flex min-w-0 items-center gap-2"
              >
                <PlayerImg
                  :player-name="entry.player.name"
                  :img="entry.player.imageUrl"
                  size="sm"
                />
                <span class="truncate text-sm font-medium">{{ entry.player.name }}</span>
                <span v-if="entry.player.team" class="truncate text-xs text-muted">
                  {{ entry.player.team.name }}
                </span>
              </SLink>
            </div>
          </div>
          <div v-if="pair" class="flex min-w-0 flex-col gap-2">
            <STabs
              :model-value="era ?? ALL_ERAS"
              :items="eraOptions"
              :ariaLabel="t('page.player.compare.era.label')"
              @update:model-value="selectEra"
            />
            <p v-if="era" class="text-xs text-muted">
              {{
                t(
                  era === "open"
                    ? "page.player.compare.era.openSince"
                    : "page.player.compare.era.preOpenUntil",
                  { date: openEraStart },
                )
              }}
            </p>
          </div>
        </div>
      </HubCrossCard>

      <HubCard v-if="playerLoadFailed" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.player.compare.loadFailed')" @retry="retryPlayers()" />
      </HubCard>

      <HubCard
        v-else-if="unknownSlugs.length > 0"
        class="flex min-h-row-stack h-row-grid items-center"
      >
        <SEmptyState
          icon="i-fluent-person-question-mark-24-regular"
          :title="t('page.player.compare.notFound', { slug: unknownSlugs.join(', ') })"
          :hint="t('page.player.compare.notFoundHint')"
        />
      </HubCard>

      <HubCard v-else-if="samePlayer" class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-people-swap-24-regular"
          :title="t('page.player.compare.samePlayer')"
          :hint="t('page.player.compare.samePlayerHint')"
        />
      </HubCard>

      <HubCard v-else-if="!pair" class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-people-24-regular"
          :title="t('page.player.compare.choose')"
          :hint="t('page.player.compare.chooseHint')"
        />
      </HubCard>

      <HubCard v-else-if="comparisonStatus === 'pending'" aria-live="polite">
        <HubListItem v-for="index in 6" :key="index" class="grid grid-cols-[1fr_auto_1fr] gap-4">
          <SSkeleton class="h-3.5 w-16 justify-self-end" />
          <SSkeleton class="h-3 w-24" />
          <SSkeleton class="h-3.5 w-16" />
        </HubListItem>
      </HubCard>

      <HubCard
        v-else-if="comparisonError || !comparison"
        class="flex min-h-row-stack h-row-grid items-center"
      >
        <SErrorState :message="t('page.player.compare.error')" @retry="refreshComparison()" />
      </HubCard>

      <template v-else>
        <section aria-labelledby="player-compare-summary-title">
          <HubRail>
            <template #caption>
              <h2 id="player-compare-summary-title">
                {{ t("page.player.compare.sections.summary") }}
              </h2>
            </template>
            <HubCard>
              <table class="w-full table-fixed text-sm">
                <caption class="sr-only">
                  {{
                    t("page.player.compare.tableCaption", {
                      a: comparison.a.player.name,
                      b: comparison.b.player.name,
                    })
                  }}
                </caption>
                <thead class="sr-only">
                  <tr>
                    <th scope="col">{{ comparison.a.player.name }}</th>
                    <th scope="col">{{ t("page.player.compare.statistic") }}</th>
                    <th scope="col">{{ comparison.b.player.name }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in summaryRows" :key="row.key" class="h-row row-separator">
                    <td :class="['px-2 text-end tabular-nums', valueClass(row, 'a')]">
                      {{ row.a }}
                      <span v-if="row.leader === 'a'" class="sr-only">
                        {{ t("page.player.compare.higher") }}
                      </span>
                    </td>
                    <th scope="row" class="w-2/5 px-2 text-center text-xs font-normal text-muted">
                      {{ row.label }}
                    </th>
                    <td :class="['px-2 text-start tabular-nums', valueClass(row, 'b')]">
                      {{ row.b }}
                      <span v-if="row.leader === 'b'" class="sr-only">
                        {{ t("page.player.compare.higher") }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </HubCard>
          </HubRail>
        </section>

        <section
          v-for="section in detailSections"
          :key="section.key"
          :aria-labelledby="`player-compare-${section.key}-title`"
        >
          <HubRail>
            <template #caption>
              <h2 :id="`player-compare-${section.key}-title`">{{ section.title }}</h2>
            </template>
            <HubCard>
              <div class="grid grid-cols-2">
                <ul
                  v-for="column in [
                    { side: 'a', player: comparison.a.player, items: section.a },
                    { side: 'b', player: comparison.b.player, items: section.b },
                  ]"
                  :key="column.side"
                  :aria-label="column.player.name"
                  :class="['min-w-0', column.side === 'b' && 'border-s border-separator']"
                >
                  <li v-for="item in column.items" :key="item.key">
                    <HubListItem :to="item.to" class="min-w-0">
                      <div class="flex min-w-0 flex-col">
                        <span class="truncate text-sm group-hover:text-highlighted">{{
                          item.label
                        }}</span>
                        <span v-if="item.meta" class="truncate text-xs text-muted">{{
                          item.meta
                        }}</span>
                      </div>
                    </HubListItem>
                  </li>
                  <li v-if="column.items.length === 0">
                    <HubListItem>
                      <span class="truncate text-xs text-muted">{{ section.empty }}</span>
                    </HubListItem>
                  </li>
                </ul>
              </div>
            </HubCard>
          </HubRail>
        </section>
      </template>
    </div>
  </HubPageBody>
</template>
