<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";

import type { ExportFormat } from "../api.ts";
import { OUTPUT_SIZES, drawFrame } from "../frame.ts";

const PREVIEW_SCALE = 0.5;

const position = defineModel<number>("position", { required: true });
const playing = defineModel<boolean>("playing", { required: true });

const { end, format, muted, poster, source, start, transitionName } = defineProps<{
  end: number;
  format: ExportFormat;
  muted: boolean;
  poster: string;
  source: string;
  start: number;
  transitionName: string;
}>();

const canvas = useTemplateRef("canvas");
const video = useTemplateRef("video");

let frameRequest = 0;

const paint = () => {
  const context = canvas.value?.getContext("2d");

  if (context === null || context === undefined || video.value === null) {
    return;
  }

  drawFrame(context, video.value, format);
};

const showFrame = () => {
  if (video.value === null) {
    return;
  }

  if (video.value.currentTime >= end) {
    video.value.currentTime = start;
  }

  position.value = video.value.currentTime;
  paint();
  frameRequest = video.value.requestVideoFrameCallback(showFrame);
};

const sync = async () => {
  if (video.value === null) {
    return;
  }

  if (playing.value) {
    try {
      await video.value.play();
    } catch {
      playing.value = false;
    }
  } else {
    video.value.pause();
  }
};

const restart = async () => {
  if (video.value !== null) {
    video.value.currentTime = start;
    await sync();
  }
};

watch(playing, sync);

watch(position, (seconds) => {
  if (video.value !== null && Math.abs(video.value.currentTime - seconds) > 0.05) {
    video.value.currentTime = seconds;
  }
});

watch(
  () => [start, end],
  () => {
    if (
      video.value !== null &&
      (video.value.currentTime < start || video.value.currentTime >= end)
    ) {
      video.value.currentTime = start;
    }
  },
);

watch(() => format, paint, { flush: "post" });

onMounted(() => {
  frameRequest = video.value?.requestVideoFrameCallback(showFrame) ?? 0;
});

onBeforeUnmount(() => {
  video.value?.cancelVideoFrameCallback(frameRequest);
});
</script>

<template>
  <div class="preview" :data-format="format">
    <canvas
      ref="canvas"
      class="preview__canvas"
      :width="OUTPUT_SIZES[format].width * PREVIEW_SCALE"
      :height="OUTPUT_SIZES[format].height * PREVIEW_SCALE"
      :style="{
        '--ratio': OUTPUT_SIZES[format].width / OUTPUT_SIZES[format].height,
        backgroundImage: `url('${poster}')`,
        viewTransitionName: transitionName,
      }"
      @click="playing = !playing"
    />
    <video
      ref="video"
      class="preview__source"
      :src="source"
      :muted="muted"
      preload="auto"
      playsinline
      @loadeddata="sync"
      @ended="restart"
    />
  </div>
</template>

<style scoped>
.preview {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  container-type: size;
}

.preview__canvas {
  width: min(100cqw, 100cqh * var(--ratio));
  aspect-ratio: var(--ratio);
  border-radius: var(--sb-radius-surface);
  background: #000 center / cover;
  cursor: pointer;
}

.preview__source {
  display: none;
}
</style>
