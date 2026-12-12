<script setup lang="ts">
import { Tooltip as STooltip } from "@sarpbc/design";
import { computed, useTemplateRef } from "vue";

import type { MomentKind } from "../api.ts";
import { formatTimecode } from "../clip.ts";

interface Marker {
  at: number;
  kind: MomentKind;
  label: string;
}

const SHORTEST_EXPORT = 1;
const STEP = 0.1;
const LARGE_STEP = 1;

const start = defineModel<number>("start", { required: true });
const end = defineModel<number>("end", { required: true });
const position = defineModel<number>("position", { required: true });

const { duration, endLabel, markers, positionLabel, startLabel } = defineProps<{
  duration: number;
  endLabel: string;
  markers: readonly Marker[];
  positionLabel: string;
  startLabel: string;
}>();

type Handle = "start" | "end" | "position";

const track = useTemplateRef("track");

const percent = (seconds: number) => `${(seconds / duration) * 100}%`;

const selection = computed(() => ({
  left: percent(start.value),
  width: percent(end.value - start.value),
}));

const move = (handle: Handle, seconds: number) => {
  if (handle === "start") {
    start.value = Math.min(Math.max(0, seconds), end.value - SHORTEST_EXPORT);
  } else if (handle === "end") {
    end.value = Math.max(Math.min(duration, seconds), start.value + SHORTEST_EXPORT);
  } else {
    position.value = Math.min(Math.max(start.value, seconds), end.value);
  }
};

const valueOf = (handle: Handle) => {
  if (handle === "start") {
    return start.value;
  }

  return handle === "end" ? end.value : position.value;
};

const secondsAt = (event: PointerEvent) => {
  const bounds = track.value?.getBoundingClientRect();

  return bounds === undefined ? 0 : ((event.clientX - bounds.left) / bounds.width) * duration;
};

const drag = (handle: Handle, event: PointerEvent) => {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  move(handle, secondsAt(event));
};

const dragging = (handle: Handle, event: PointerEvent) => {
  if (
    event.currentTarget instanceof HTMLElement &&
    event.currentTarget.hasPointerCapture(event.pointerId)
  ) {
    move(handle, secondsAt(event));
  }
};

const nudge = (handle: Handle, event: KeyboardEvent) => {
  const step = event.shiftKey ? LARGE_STEP : STEP;

  if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    move(handle, valueOf(handle) - step);
  } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    move(handle, valueOf(handle) + step);
  }
};
</script>

<template>
  <div class="timeline">
    <div
      ref="track"
      class="timeline__track"
      role="slider"
      tabindex="0"
      :aria-label="positionLabel"
      aria-valuemin="0"
      :aria-valuemax="duration.toFixed(1)"
      :aria-valuenow="position.toFixed(1)"
      :aria-valuetext="formatTimecode(position)"
      @pointerdown="drag('position', $event)"
      @pointermove="dragging('position', $event)"
      @keydown="nudge('position', $event)"
    >
      <div class="timeline__selection" :style="selection" />
      <STooltip v-for="marker in markers" :key="marker.at" :text="marker.label">
        <span
          class="timeline__marker"
          :data-kind="marker.kind"
          :style="{ left: percent(marker.at) }"
        />
      </STooltip>
      <span class="timeline__playhead" :style="{ left: percent(position) }" />
    </div>
    <span
      v-for="handle in ['start', 'end'] as const"
      :key="handle"
      class="timeline__handle"
      :data-handle="handle"
      role="slider"
      tabindex="0"
      :style="{ left: percent(valueOf(handle)) }"
      :aria-label="handle === 'start' ? startLabel : endLabel"
      aria-valuemin="0"
      :aria-valuemax="duration.toFixed(1)"
      :aria-valuenow="valueOf(handle).toFixed(1)"
      :aria-valuetext="formatTimecode(valueOf(handle))"
      @pointerdown.stop="drag(handle, $event)"
      @pointermove="dragging(handle, $event)"
      @keydown="nudge(handle, $event)"
    />
  </div>
</template>

<style scoped>
.timeline {
  position: relative;
  height: 40px;
  margin-inline: 6px;
  touch-action: none;
  user-select: none;
}

.timeline__track {
  position: absolute;
  inset: 8px 0;
  border-radius: var(--sb-radius-control);
  background: var(--sb-bg-elevated);
  cursor: pointer;
}

.timeline__selection {
  position: absolute;
  inset-block: 0;
  border-radius: var(--sb-radius-control);
  background: color-mix(in oklch, var(--sb-primary) 28%, transparent);
}

.timeline__marker {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  border: 2px solid var(--sb-bg);
  border-radius: 50%;
  background: var(--kind);
  translate: -50% -50%;
}

.timeline__playhead {
  position: absolute;
  inset-block: -4px;
  width: 2px;
  background: var(--sb-text-highlighted);
  translate: -50% 0;
  pointer-events: none;
}

.timeline__handle {
  position: absolute;
  inset-block: 4px;
  width: 12px;
  border-radius: var(--sb-radius-control);
  background: var(--sb-primary);
  cursor: ew-resize;
}

.timeline__handle[data-handle="start"] {
  translate: -100% 0;
}

.timeline__track:focus-visible,
.timeline__handle:focus-visible {
  outline: 2px solid var(--sb-primary);
  outline-offset: 2px;
}
</style>
