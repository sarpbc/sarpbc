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
    events: upcomingEvents,
    key: "upcoming" as const,
    live: liveEvents,
  },
  {
    emptyIcon: "i-fluent-checkmark-circle-24-regular",
    events: pastEvents,
    key: "past" as const,
    live: [],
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

          <div
            v-else-if="group.live.length > 0 || group.events.length > 0"
            class="flex flex-col gap-4"
          >
            <div v-if="group.live.length > 0" class="flex flex-col gap-2">
              <h3
                class="flex h-row min-h-row items-end pb-2 pl-2 text-sm font-medium text-highlighted"
              >
                {{ t(`page.${kind}.slug.events.live`) }}
              </h3>
              <div class="flex flex-col border border-separator divide-y divide-separator">
                <SLink
                  v-for="event in group.live"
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
              v-if="group.events.length > 0"
              class="flex flex-col border border-separator divide-y divide-separator"
            >
              <SLink
                v-for="event in group.events"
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
                  <SBadge
                    v-if="
                      group.key === 'past' &&
                      event.isWinner &&
                      !isConcealed({ tournamentId: event.id })
                    "
                    color="info"
                  >
                    {{ t(`page.${kind}.slug.events.winner`) }}
                  </SBadge>
                  <span v-else class="text-xs text-muted">
                    {{ t(tournamentStatusLabelKey(event.status)) }}
                  </span>
                </div>
              </SLink>
            </div>
          </div>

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
