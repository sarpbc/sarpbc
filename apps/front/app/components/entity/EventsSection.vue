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
const { isConcealed } = useSpoilerFree();

const groups = computed(() => [
  {
    emptyIcon: "i-fluent-calendar-clock-24-regular",
    key: "upcoming" as const,
    rows: [
      ...liveEvents.map((event) => ({ event, live: true })),
      ...upcomingEvents.map((event) => ({ event, live: false })),
    ],
  },
  {
    emptyIcon: "i-fluent-checkmark-circle-24-regular",
    key: "past" as const,
    rows: pastEvents.map((event) => ({ event, live: false })),
  },
]);

const headingId = (key: string) => `${kind}-events-${key}-title`;

const eventMeta = (event: EntityEventListItem) =>
  [
    distinctStageName(event),
    event.formatLabel,
    formatTournamentDateRange(event.beginAt, event.endAt, locale.value),
  ].filter(Boolean);
</script>

<template>
  <div class="flex flex-col gap-8">
    <section v-if="hasError" :aria-labelledby="headingId('all')">
      <HubRail>
        <template #caption>
          <h2 :id="headingId('all')">
            {{ t(`page.${kind}.slug.events.sectionTitle`) }}
          </h2>
        </template>
        <HubCard>
          <SErrorState :message="t(`page.${kind}.slug.events.error`)" @retry="emit('retry')" />
        </HubCard>
      </HubRail>
    </section>

    <template v-else>
      <section v-for="group in groups" :key="group.key" :aria-labelledby="headingId(group.key)">
        <HubRail>
          <template #caption>
            <h2 :id="headingId(group.key)">
              {{ t(`page.${kind}.slug.events.headings.${group.key}`) }}
            </h2>
          </template>

          <div v-if="pending" class="flex flex-col gap-2" aria-live="polite">
            <HubCard v-for="index in 2" :key="index">
              <div class="flex items-center gap-3 py-2 px-3">
                <SSkeleton class="h-3 w-16 shrink-0" />
                <div class="flex flex-1 flex-col gap-1">
                  <SSkeleton class="h-3 w-40" />
                  <SSkeleton class="h-3 w-28" />
                </div>
              </div>
            </HubCard>
          </div>

          <HubCard v-else-if="group.rows.length > 0">
            <ul class="flex flex-col">
              <li v-for="{ event, live } in group.rows" :key="event.id">
                <HubListItem
                  :to="$localePath(tournamentStagePath(event.event.slug, event.slug))"
                  class="gap-3"
                >
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="truncate text-sm font-medium text-highlighted">
                      {{ event.event.name }}
                    </span>
                    <HubMeta
                      v-if="eventMeta(event).length > 0"
                      :parts="eventMeta(event)"
                      class="text-xs text-muted"
                    />
                  </span>
                  <MatchLiveBadge v-if="live" />
                  <SBadge
                    v-else-if="
                      group.key === 'past' &&
                      event.isWinner &&
                      !isConcealed({ tournamentId: event.id })
                    "
                    color="info"
                  >
                    {{ t(`page.${kind}.slug.events.winner`) }}
                  </SBadge>
                  <span v-else class="shrink-0 text-xs text-muted">
                    {{ t(tournamentStatusLabelKey(event.status)) }}
                  </span>
                </HubListItem>
              </li>
            </ul>
          </HubCard>

          <HubCard v-else>
            <div class="flex flex-col items-center gap-2 py-8 px-4 text-center">
              <Icon :name="group.emptyIcon" class="text-3xl text-muted" />
              <p class="text-sm text-muted text-pretty">
                {{ t(`page.${kind}.slug.events.${group.key}.empty`) }}
              </p>
              <p class="text-xs text-muted text-pretty">
                {{ t(`page.${kind}.slug.events.${group.key}.emptyHint`) }}
              </p>
            </div>
          </HubCard>
        </HubRail>
      </section>
    </template>
  </div>
</template>
