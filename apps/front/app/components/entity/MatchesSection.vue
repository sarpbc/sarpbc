<script lang="ts" setup>
import type { MatchListItem } from "@sarpbc/types";
import type { EntityKind } from "~/types/entity";

const {
  kind,
  upcomingMatches,
  pastMatches,
  liveMatches = [],
  pending = false,
  hasError = false,
} = defineProps<{
  kind: EntityKind;
  upcomingMatches: MatchListItem[];
  pastMatches: MatchListItem[];
  liveMatches?: MatchListItem[];
  pending?: boolean;
  hasError?: boolean;
}>();

const emit = defineEmits<{
  retry: [];
}>();

const { t } = useI18n();

const groups = computed(() => [
  {
    emptyIcon: "i-fluent-calendar-clock-24-regular",
    key: "upcoming" as const,
    live: liveMatches,
    matches: upcomingMatches,
    variant: "upcoming" as const,
  },
  {
    emptyIcon: "i-fluent-checkmark-circle-24-regular",
    key: "past" as const,
    live: [],
    matches: pastMatches,
    variant: "result" as const,
  },
]);

const headingId = (key: string) => `${kind}-matches-${key}-title`;
</script>

<template>
  <div class="flex flex-col gap-8">
    <section v-if="hasError" :aria-labelledby="headingId('all')">
      <HubRail>
        <template #caption>
          <h2 :id="headingId('all')">
            {{ t(`page.${kind}.slug.matches.sectionTitle`) }}
          </h2>
        </template>
        <HubCard>
          <SErrorState :message="t(`page.${kind}.slug.matches.error`)" @retry="emit('retry')" />
        </HubCard>
      </HubRail>
    </section>

    <template v-else>
      <section v-for="group in groups" :key="group.key" :aria-labelledby="headingId(group.key)">
        <HubRail>
          <template #caption>
            <h2 :id="headingId(group.key)">
              {{ t(`page.${kind}.slug.matches.headings.${group.key}`) }}
            </h2>
          </template>

          <div v-if="pending" class="flex flex-col gap-2" aria-live="polite">
            <HubCard v-for="index in 2" :key="index">
              <div class="w-full grid grid-cols-3 gap-2 py-2 px-2 items-center">
                <div class="col-span-2 flex flex-col gap-1">
                  <SSkeleton class="h-3 w-24" />
                  <SSkeleton class="h-3 w-28" />
                </div>
                <SSkeleton class="col-span-1 h-3 w-10 justify-self-end" />
              </div>
            </HubCard>
          </div>

          <div
            v-else-if="group.live.length > 0 || group.matches.length > 0"
            class="flex flex-col gap-4"
          >
            <MatchListGroup v-if="group.live.length > 0" :matches="group.live" variant="live" />
            <MatchListGroup
              v-if="group.matches.length > 0"
              :matches="group.matches"
              :variant="group.variant"
            />
          </div>

          <HubCard v-else>
            <div class="flex flex-col items-center gap-2 py-8 px-4 text-center">
              <Icon :name="group.emptyIcon" class="text-3xl text-muted" />
              <p class="text-sm text-muted text-pretty">
                {{ t(`page.${kind}.slug.matches.${group.key}.empty`) }}
              </p>
              <p class="text-xs text-muted text-pretty">
                {{ t(`page.${kind}.slug.matches.${group.key}.emptyHint`) }}
              </p>
            </div>
          </HubCard>
        </HubRail>
      </section>
    </template>
  </div>
</template>
