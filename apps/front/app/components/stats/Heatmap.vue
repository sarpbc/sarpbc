<script lang="ts" setup>
import { HEATMAP_COLUMNS, HEATMAP_ROWS } from "@sarpbc/types";
import type { Heatmap } from "@sarpbc/types";

const {
  heatmap,
  name,
  compact = false,
} = defineProps<{
  heatmap: Heatmap;
  name: string;
  compact?: boolean;
}>();

const { t, locale } = useI18n();

const blurId = useId();
const clipId = useId();

const THIRD_ROWS = HEATMAP_ROWS / 3;
const UNITS_PER_CELL = 8192 / HEATMAP_COLUMNS;
const CORNER = 1152 / UNITS_PER_CELL;
const GOAL_WIDTH = 1786 / UNITS_PER_CELL;
const GOAL_DEPTH = 880 / UNITS_PER_CELL;
const CENTER_RADIUS = 1000 / UNITS_PER_CELL;
const GOAL_TOP = (HEATMAP_COLUMNS - GOAL_WIDTH) / 2;

const PITCH = [
  `M ${CORNER} 0`,
  `H ${HEATMAP_ROWS - CORNER}`,
  `L ${HEATMAP_ROWS} ${CORNER}`,
  `V ${HEATMAP_COLUMNS - CORNER}`,
  `L ${HEATMAP_ROWS - CORNER} ${HEATMAP_COLUMNS}`,
  `H ${CORNER}`,
  `L 0 ${HEATMAP_COLUMNS - CORNER}`,
  `V ${CORNER}`,
  "Z",
].join(" ");

const style = useHeatmapStyle();

const image = shallowRef<string | null>(null);

if (import.meta.client) {
  watch(
    [() => heatmap.cells, style],
    () => {
      image.value = heatmapImage(heatmap.cells, style.value);
    },
    { deep: true, immediate: true },
  );
}

const percentFormat = computed(
  () => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 0, style: "percent" }),
);

const thirds = computed(() => {
  const total = heatmap.cells.reduce((sum, value) => sum + value, 0);

  const share = (third: number) => {
    const values = heatmap.cells.slice(
      third * THIRD_ROWS * HEATMAP_COLUMNS,
      (third + 1) * THIRD_ROWS * HEATMAP_COLUMNS,
    );

    return total === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / total;
  };

  return (
    [
      ["defensive", 2],
      ["middle", 1],
      ["offensive", 0],
    ] as const
  ).map(([third, index]) => ({
    label: t(`components.heatmap.thirds.${third}`),
    third,
    value: percentFormat.value.format(share(index)),
  }));
});

const summary = computed(() =>
  t("components.heatmap.label", {
    defensive: thirds.value[0]?.value ?? "",
    middle: thirds.value[1]?.value ?? "",
    name,
    offensive: thirds.value[2]?.value ?? "",
  }),
);
</script>

<template>
  <figure class="flex min-w-0 flex-col gap-1">
    <figcaption class="truncate text-xs text-default">{{ name }}</figcaption>
    <svg
      role="img"
      :aria-label="summary"
      :viewBox="`${-GOAL_DEPTH - 0.2} -0.2 ${HEATMAP_ROWS + 2 * GOAL_DEPTH + 0.4} ${HEATMAP_COLUMNS + 0.4}`"
      class="w-full"
    >
      <title>{{ summary }}</title>
      <defs>
        <filter :id="blurId" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur :stdDeviation="style.blur" />
        </filter>
        <clipPath :id="clipId">
          <path :d="PITCH" />
        </clipPath>
      </defs>
      <path :d="PITCH" class="fill-(--sb-ink-900)" />
      <g v-if="image" :clip-path="`url(#${clipId})`">
        <image
          :href="image"
          :width="HEATMAP_ROWS"
          :height="HEATMAP_COLUMNS"
          preserveAspectRatio="none"
          :filter="`url(#${blurId})`"
        />
      </g>
      <g class="fill-none stroke-(--sb-ink-500)" stroke-opacity="0.6" stroke-width="0.1">
        <path :d="PITCH" />
        <line :x1="HEATMAP_ROWS / 2" y1="0" :x2="HEATMAP_ROWS / 2" :y2="HEATMAP_COLUMNS" />
        <circle :cx="HEATMAP_ROWS / 2" :cy="HEATMAP_COLUMNS / 2" :r="CENTER_RADIUS" />
        <rect :x="-GOAL_DEPTH" :y="GOAL_TOP" :width="GOAL_DEPTH" :height="GOAL_WIDTH" />
        <rect :x="HEATMAP_ROWS" :y="GOAL_TOP" :width="GOAL_DEPTH" :height="GOAL_WIDTH" />
      </g>
    </svg>
    <dl v-if="!compact" class="grid grid-cols-3 gap-1 text-xs">
      <div v-for="entry in thirds" :key="entry.third" class="flex min-w-0 flex-col">
        <dt class="truncate text-muted">{{ entry.label }}</dt>
        <dd class="text-default tabular-nums">{{ entry.value }}</dd>
      </div>
    </dl>
  </figure>
</template>
