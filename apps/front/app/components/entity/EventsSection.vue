<script lang="ts" setup>
import { distinctStageName, tournamentStagePath } from "@sarpbc/utils";
import type { EntityEventListItem, EntityEventsKind } from "~/types/entity";
import { formatTournamentDateRange, tournamentStatusLabelKey } from "~/utils/tournament-status";

const {
  kind,
  upcomingEvents,
  pastEvents,
  liveEvents = [],
  pending = false,
  hasError = false,
} = defineProps<{
  kind: EntityEventsKind;
  upcomingEvents: EntityEventListItem[];
  pastEvents: EntityEventListItem[];
  liveEvents?: EntityEventListItem[];
  pending?: boolean;
  hasError?: boolean;
}>();

const emit = defineEmits<{
  retry: [];
}>();

const { t, locale } = useI18n();
const { tab, emptyIcon, setTab } = useEntityListTab("events");
const { isConcealed } = useSpoilerFree();

const headingId = computed(() => `${kind}-events-title`);

const tabItems = computed(() => [
  { label: t(`page.${kind}.slug.events.tabs.upcoming`), value: "upcoming" as const },
  { label: t(`page.${kind}.slug.events.tabs.past`), value: "past" as const },
]);

usePageOptionAgentTool({
  choose: setTab,
  control: () => t(`page.${kind}.slug.events.sectionTitle`),
  current: tab,
  options: tabItems,
});

const activeEvents = computed(() => (tab.value === "past" ? pastEvents : upcomingEvents));

const live = computed(() => (tab.value === "upcoming" ? liveEvents : []));

const hasEvents = computed(() => live.value.length > 0 || activeEvents.value.length > 0);

const eventMeta = (event: EntityEventListItem) =>
  [
    distinctStageName(event),
    event.formatLabel,
    formatTournamentDateRange(event.beginAt, event.endAt, locale.value),
  ].filter(Boolean);
</script>

<template>
  <section :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <div class="flex w-full items-end justify-between gap-2">
          <h2 :id="headingId">
            {{ t(`page.${kind}.slug.events.sectionTitle`) }}
          </h2>
          <STabs
            variant="subtle"
            :model-value="tab"
            :items="tabItems"
            :ariaLabel="t(`page.${kind}.slug.events.sectionTitle`)"
            @update:model-value="setTab"
          />
        </div>
      </template>

      <div v-if="pending" class="flex flex-col gap-2" aria-live="polite">
        <HubCard v-for="index in 3" :key="index">
          <div class="flex items-center gap-3 py-2 px-3">
            <SSkeleton class="h-3 w-16 shrink-0" />
            <div class="flex flex-1 flex-col gap-1">
              <SSkeleton class="h-3 w-40" />
              <SSkeleton class="h-3 w-28" />
            </div>
          </div>
        </HubCard>
      </div>

      <HubCard v-else-if="hasError">
        <SErrorState :message="t(`page.${kind}.slug.events.error`)" @retry="emit('retry')" />
      </HubCard>

      <div v-else-if="hasEvents" class="flex flex-col gap-4">
        <div v-if="live.length > 0" class="flex flex-col gap-2">
          <h3 class="flex h-row min-h-row items-end pb-2 pl-2 text-sm font-medium text-highlighted">
            {{ t(`page.${kind}.slug.events.live`) }}
          </h3>
          <div class="flex flex-col border border-separator divide-y divide-separator">
            <SLink
              v-for="event in live"
              :key="event.id"
              :to="$localePath(tournamentStagePath(event.event.slug, event.slug))"
              class="flex items-center gap-3 p-3 interactive-surface"
            >
              <div class="flex-1 min-w-0">
                <p class="font-medium truncate">{{ event.event.name }}</p>
                <HubMeta
                  v-if="eventMeta(event).length > 0"
                  :parts="eventMeta(event)"
                  class="text-sm text-muted"
                />
              </div>
              <MatchLiveBadge />
            </SLink>
          </div>
        </div>

        <div
          v-if="activeEvents.length > 0"
          class="flex flex-col border border-separator divide-y divide-separator"
        >
          <SLink
            v-for="event in activeEvents"
            :key="event.id"
            :to="$localePath(tournamentStagePath(event.event.slug, event.slug))"
            class="flex items-center gap-3 p-3 interactive-surface"
          >
            <div class="flex-1 min-w-0">
              <p class="font-medium truncate">{{ event.event.name }}</p>
              <HubMeta
                v-if="eventMeta(event).length > 0"
                :parts="eventMeta(event)"
                class="text-sm text-muted"
              />
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span v-if="tab === 'upcoming'" class="text-xs text-muted">
                {{ t(tournamentStatusLabelKey(event.status)) }}
              </span>
              <SBadge
                v-if="tab === 'past' && event.isWinner && !isConcealed({ tournamentId: event.id })"
                color="info"
              >
                {{ t(`page.${kind}.slug.events.winner`) }}
              </SBadge>
              <span v-else-if="tab === 'past'" class="text-xs text-muted">
                {{ t(tournamentStatusLabelKey(event.status)) }}
              </span>
            </div>
          </SLink>
        </div>
      </div>

      <HubCard v-else>
        <div class="flex flex-col items-center gap-2 py-8 px-4 text-center">
          <Icon :name="emptyIcon" class="text-3xl text-muted" />
          <p class="text-sm text-muted text-pretty">
            {{ t(`page.${kind}.slug.events.${tab}.empty`) }}
          </p>
          <p class="text-xs text-muted text-pretty">
            {{ t(`page.${kind}.slug.events.${tab}.emptyHint`) }}
          </p>
        </div>
      </HubCard>
    </HubRail>
  </section>
</template>
