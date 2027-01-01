<script lang="ts" setup>
import type { TabLink } from "@sarpbc/design";
import { RANKING_REGIONS } from "@sarpbc/types";

const RULES = ["points", "rosters", "age"] as const;

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

const route = useRoute();
const localePath = useLocalePath();

const region = computed(() => parseRankingRegion(routeQueryString(route.query.region)));

const { data: entries, pending, error, refresh } = await useRanking({ lazy: false, region });

const tabItems = computed(() =>
  [null, ...RANKING_REGIONS].map(
    (value) =>
      ({
        active: region.value === value,
        label: t(`page.ranking.regions.${value ?? "world"}`),
        to: { path: localePath("/ranking"), query: value ? { region: value } : {} },
      }) satisfies TabLink,
  ),
);

const title = computed(() =>
  region.value
    ? t("page.ranking.regionTitle", { region: t(`page.ranking.regions.${region.value}`) })
    : t("page.ranking.title"),
);

const rules = computed(() =>
  RULES.map((rule) => ({
    content: t(`page.ranking.rules.${rule}.text`),
    label: t(`page.ranking.rules.${rule}.title`),
  })),
);

const rulesId = useId();

setPageSeo({
  description: t("page.ranking.description"),
  title: t("page.ranking.seoTitle"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ title }}</template>
    </HubPageHeader>

    <HubTabNav :items="tabItems" :ariaLabel="t('page.ranking.regionsLabel')" />

    <HubCard v-if="pending && entries.length === 0" aria-live="polite">
      <span class="sr-only">{{ t("common.loading") }}</span>
      <HubListItem v-for="index in 10" :key="index" class="gap-3">
        <SSkeleton class="h-3 w-5 shrink-0" />
        <SSkeleton class="size-7 shrink-0" />
        <SSkeleton class="h-3 max-w-72 flex-1" />
        <SSkeleton class="h-3 w-16 shrink-0" />
      </HubListItem>
    </HubCard>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.ranking.error')" @retry="refresh()" />
    </HubCard>

    <HubCard v-else-if="entries.length > 0">
      <ol>
        <RankingRow v-for="entry in entries" :key="entry.team.slug" :entry="entry" />
      </ol>
    </HubCard>

    <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
      <SEmptyState
        icon="i-fluent-trophy-24-regular"
        :title="t('page.ranking.empty.title')"
        :hint="t('page.ranking.empty.hint')"
      />
    </HubCard>

    <section :aria-labelledby="rulesId">
      <HubRail>
        <template #caption>
          <h2 :id="rulesId">{{ t("page.ranking.rules.title") }}</h2>
        </template>
        <SAccordion :items="rules" />
      </HubRail>
    </section>
  </div>
</template>
