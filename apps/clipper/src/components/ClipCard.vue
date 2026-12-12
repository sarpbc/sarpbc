<script setup lang="ts">
import { ContextMenu as SContextMenu, useToast } from "@sarpbc/design";
import { convertFileSrc } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { copyFile } from "../api.ts";
import type { Clip } from "../api.ts";
import { playKindOf } from "../clip.ts";
import { useClipLabels } from "../labels.ts";

import PlayIcon from "./PlayIcon.vue";

const TILT_DEGREES = 8;
const STAGGER_MS = 50;
const STAGGERED_CARDS = 8;

const { clip, order } = defineProps<{ clip: Clip; order: number }>();

const emit = defineEmits<{ remove: [] }>();

const { t } = useI18n();
const { playLabel } = useClipLabels();

const kind = computed(() => playKindOf(clip));

const toast = useToast();

const copy = async () => {
  try {
    await copyFile(clip.videoPath);
    toast.add({ color: "success", title: t("clip.copied") });
  } catch (error) {
    toast.add({ color: "danger", description: String(error), title: t("clip.copyFailed") });
  }
};

const actions = computed(() => [
  [
    {
      icon: "i-lucide-play",
      label: t("clip.open"),
      onSelect: () => {
        location.hash = `#/clip/${clip.id}`;
      },
    },
    {
      icon: "i-lucide-folder-open",
      label: t("clip.reveal"),
      onSelect: () => revealItemInDir(clip.videoPath),
    },
    { icon: "i-lucide-copy", label: t("clip.copy"), onSelect: copy },
  ],
  [
    {
      danger: true,
      icon: "i-lucide-trash-2",
      label: t("clip.delete"),
      onSelect: () => emit("remove"),
    },
  ],
]);

const previewing = ref(false);
const played = ref(0);

const follow = (event: Event) => {
  if (event.target instanceof HTMLVideoElement && event.target.duration > 0) {
    played.value = event.target.currentTime / event.target.duration;
  }
};

const calm = matchMedia("(prefers-reduced-motion: reduce)");

const tilt = (event: PointerEvent) => {
  if (calm.matches || !(event.currentTarget instanceof HTMLElement)) {
    return;
  }

  const box = event.currentTarget.getBoundingClientRect();
  const across = (event.clientX - box.left) / box.width - 0.5;
  const down = (event.clientY - box.top) / box.height - 0.5;

  event.currentTarget.style.transform = `rotateX(${-down * TILT_DEGREES}deg) rotateY(${across * TILT_DEGREES}deg)`;
};

const settle = (event: PointerEvent) => {
  previewing.value = false;
  played.value = 0;

  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.style.transform = "";
  }
};
</script>

<template>
  <SContextMenu :items="actions">
    <a
      class="card"
      :href="`#/clip/${clip.id}`"
      :data-kind="kind"
      :aria-label="kind === null ? undefined : playLabel(kind)"
      :style="{ animationDelay: `${Math.min(order, STAGGERED_CARDS) * STAGGER_MS}ms` }"
      @pointerenter="previewing = true"
      @pointermove="tilt"
      @pointerleave="settle"
    >
      <span class="card__picture" :style="{ viewTransitionName: `clip-${clip.id}` }">
        <img :src="convertFileSrc(clip.thumbnailPath)" alt="" loading="lazy" />
        <video
          v-if="previewing"
          class="card__video"
          :src="convertFileSrc(clip.videoPath)"
          muted
          loop
          autoplay
          playsinline
          @timeupdate="follow"
        />
        <span v-if="kind !== null" class="card__kind"><PlayIcon :kind="kind" /></span>
        <span class="card__scrub" :style="{ transform: `scaleX(${played})` }" />
      </span>
    </a>
  </SContextMenu>
</template>

<style scoped>
.card {
  display: block;
  color: var(--sb-text-highlighted);
  text-decoration: none;
  transition: transform 0.35s var(--clip-out);
}

.card:focus-visible {
  outline: 2px solid var(--sb-primary);
  outline-offset: 4px;
  border-radius: var(--sb-radius-surface);
}

.card__picture {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--sb-radius-surface);
  background: var(--sb-bg-muted);
}

.card__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card__picture img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card__scrub {
  position: absolute;
  inset-block-end: 0;
  inset-inline: 0;
  height: 3px;
  background: var(--kind);
  transform-origin: left;
  transition: transform 0.25s linear;
}

.card__kind {
  position: absolute;
  inset-block-start: 2px;
  inset-inline-start: 2px;
  display: flex;
  padding: 3px;
  border-radius: calc(var(--sb-radius-surface) - 2px);
  background: var(--kind);
  box-shadow: 0 2px 6px rgb(0 0 0 / 45%);
}

.card__kind :deep(.play-icon) {
  width: 14px;
  height: 14px;
  color: var(--sb-bg);
}
</style>
