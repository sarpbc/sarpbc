<script lang="ts" setup>
import { tournamentEventPath } from "@sarpbc/utils";
import { getTournamentStatus, tournamentStatusLabelKey } from "~/utils/tournament-status";
import type { TournamentStatus } from "~/utils/tournament-status";

const EVENT_LIMIT = 4;

const { t } = useI18n();
const localePath = useLocalePath();

const { data: events, pending } = await useAsyncData(
  "career-real-scene-events",
  async () => {
    const { events: active } = await getEvents({ activeOnly: true, limit: 50 });

    return active
      .flatMap((event) => {
        const status: TournamentStatus | null = getTournamentStatus(event);

        return status === "live" || status === "upcoming"
          ? [
              {
                beginAt: new Date(event.beginAt ?? 0).getTime(),
                name: event.name,
                slug: event.slug,
                status,
              },
            ]
          : [];
      })
      .toSorted(
        (a, b) =>
          Number(b.status === "live") - Number(a.status === "live") || a.beginAt - b.beginAt,
      )
      .slice(0, EVENT_LIMIT);
  },
  { default: () => [] },
);

const hubLinks = computed(() => [
  { label: t("general.players"), to: localePath("/player") },
  { label: t("general.teams"), to: localePath("/team") },
  { label: t("general.tournaments"), to: localePath("/tournaments") },
  { label: t("general.stats"), to: localePath("/stats") },
]);
</script>

<template>
  <section class="flex flex-col gap-2" aria-labelledby="career-real-scene-title">
    <div class="space-y-1 text-center">
      <h2 id="career-real-scene-title" class="text-sm font-medium text-highlighted">
        {{ t("page.game.career.realScene.title") }}
      </h2>
      <p class="text-xs text-muted">{{ t("page.game.career.realScene.body") }}</p>
    </div>

    <HubCard v-if="pending && !events.length" aria-live="polite">
      <span class="sr-only">{{ t("common.loading") }}</span>
      <HubListItem v-for="index in 2" :key="index">
        <SSkeleton class="h-3 w-48" />
      </HubListItem>
    </HubCard>

    <HubCard v-else-if="events.length">
      <ul>
        <li v-for="event in events" :key="event.slug">
          <HubListItem :to="localePath(tournamentEventPath(event.slug))" class="min-w-0 gap-3">
            <span class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">
              {{ event.name }}
            </span>
            <span class="shrink-0 text-xs text-muted">
              {{ t(tournamentStatusLabelKey(event.status)) }}
            </span>
          </HubListItem>
        </li>
      </ul>
    </HubCard>

    <nav :aria-label="t('page.game.career.realScene.title')">
      <ul class="grid grid-cols-2 gap-2">
        <li v-for="link in hubLinks" :key="link.to">
          <SButton :to="link.to" variant="secondary" block>{{ link.label }}</SButton>
        </li>
      </ul>
    </nav>
  </section>
</template>
