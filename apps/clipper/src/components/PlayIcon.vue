<script setup lang="ts">
import { useId } from "vue";

import AppIcon from "../AppIcon.vue";
import type { PlayKind } from "../clip.ts";

const { kind } = defineProps<{ kind: PlayKind }>();

const FRAME =
  "M2.75 16.25V5.5C2.75 4.667 3.167 4.25 4 4.25H16C16.833 4.25 17.25 4.667 17.25 5.5V16.25";

const SHIELD = "M10 2.4L16.75 5.1V10C16.75 13.9 14.2 16.5 10 17.75C5.8 16.5 3.25 13.9 3.25 10V5.1Z";

const net = useId();
</script>

<template>
  <AppIcon v-if="kind === 'manual'" class="play-icon" name="i-lucide-scissors" />
  <svg
    v-else
    class="play-icon"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="kind === 'goal'">
      <mask :id="net">
        <rect width="20" height="20" fill="white" stroke="none" />
        <circle cx="10" cy="12.25" r="4.25" fill="black" stroke="none" />
      </mask>
      <path :d="`${FRAME}Z`" fill="currentColor" fill-opacity="0.16" stroke="none" />
      <path
        d="M6.4 4.25V16.25M10 4.25V16.25M13.6 4.25V16.25M2.75 8.25H17.25M2.75 12.25H17.25"
        stroke-width="0.75"
        stroke-linecap="butt"
        opacity="0.5"
        :mask="`url(#${net})`"
      />
      <path :d="FRAME" />
      <circle cx="10" cy="12.25" r="2.75" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="kind === 'assist'">
      <circle cx="4.75" cy="15.25" r="2.25" />
      <g fill="currentColor" stroke="none">
        <circle cx="8.135" cy="11.865" r="0.8" />
        <circle cx="9.963" cy="10.037" r="0.8" />
        <circle cx="11.793" cy="8.207" r="0.8" />
        <circle cx="15" cy="5" r="2.75" />
      </g>
    </template>
    <template v-else>
      <path :d="SHIELD" fill="currentColor" fill-opacity="0.16" />
      <circle cx="10" cy="9.75" r="2.75" fill="currentColor" stroke="none" />
    </template>
  </svg>
</template>

<style scoped>
.play-icon {
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--kind);
}
</style>
