<script lang="ts" setup>
import type { CareerEventOutcome, CareerStats } from "~/types/career";

const { outcome } = defineProps<{
  outcome: CareerEventOutcome;
}>();

const emit = defineEmits<{
  continue: [];
}>();

const { t } = useI18n();

const eventKey = computed(() => `page.game.career.events.${outcome.eventId}`);

const outcomeCopy = computed(() => {
  const key = outcome.failed ? "failure" : "outcome";

  return t(`${eventKey.value}.choices.${outcome.choiceId}.${key}`);
});

const statRows = computed(() => {
  const keys: (keyof CareerStats)[] = ["rating", "form", "morale"];

  return keys.flatMap((stat) => {
    const value = outcome.delta[stat] ?? 0;

    return value === 0 ? [] : [{ stat, value }];
  });
});

const deltaGridClass = computed(() => {
  switch (statRows.value.length) {
    case 1: {
      return "grid-cols-1";
    }

    case 2: {
      return "grid-cols-2";
    }

    default: {
      return "grid-cols-3";
    }
  }
});

const formatDelta = (value: number) => (value > 0 ? `+${value}` : `${value}`);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="space-y-2">
      <h2 class="text-lg font-medium tracking-tight">
        {{ t(`${eventKey}.title`) }}
      </h2>
      <p class="text-sm text-muted text-pretty">
        {{ outcomeCopy }}
      </p>
    </div>

    <ul
      v-if="statRows.length > 0"
      class="grid h-[calc(var(--spacing-row-compact)*2)] min-h-[calc(var(--spacing-row-compact)*2)] overflow-hidden rounded-control border border-default divide-x divide-(--ui-border)"
      :class="deltaGridClass"
    >
      <li
        v-for="row in statRows"
        :key="row.stat"
        class="flex flex-col items-center justify-center text-center"
      >
        <p class="text-xs text-muted">{{ t(`page.game.career.stats.${row.stat}`) }}</p>
        <p
          class="text-lg font-medium tabular-nums"
          :class="row.value > 0 ? 'text-green-text' : 'text-red-text'"
        >
          {{ formatDelta(row.value) }}
        </p>
      </li>
    </ul>

    <SButton block @click="emit('continue')">
      {{ t("page.game.career.event.continue") }}
    </SButton>
  </div>
</template>
