<script lang="ts" setup>
import type { CareerStats } from "~/types/career";

const { stats, signed = false } = defineProps<{
  stats: Partial<CareerStats>;
  signed?: boolean;
}>();

const { t } = useI18n();

const STAT_KEYS = ["rating", "form", "morale"] as const;

const cells = computed(() =>
  STAT_KEYS.map((stat) => {
    const value = stats[stat] ?? 0;

    if (!signed) {
      return { stat, text: `${value}`, tone: "text-highlighted" };
    }

    if (value === 0) {
      return { stat, text: "0", tone: "text-muted" };
    }

    return value > 0
      ? { stat, text: `+${value}`, tone: "text-green-text" }
      : { stat, text: `−${-value}`, tone: "text-red-text" };
  }),
);
</script>

<template>
  <span class="flex shrink-0">
    <span v-for="cell in cells" :key="cell.stat" class="flex w-14 flex-col items-center">
      <span class="text-xs text-muted">{{ t(`page.game.career.stats.${cell.stat}`) }}</span>
      <span class="font-medium tabular-nums" :class="cell.tone">{{ cell.text }}</span>
    </span>
  </span>
</template>
