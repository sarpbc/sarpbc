<script setup lang="ts">
import {
  Button as SButton,
  FormField as SFormField,
  Modal as SModal,
  Radio as SRadio,
  RadioGroup as SRadioGroup,
  Switch as SSwitch,
  Textarea as STextarea,
  useToast,
} from "@sarpbc/design";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { EXPORT_FORMATS, copyFile, deleteClip, exportClip } from "../api.ts";
import type { Clip, ExportFormat, ExportProgress } from "../api.ts";
import { formatTimecode, headlineOf } from "../clip.ts";
import ClipPreview from "../components/ClipPreview.vue";
import ClipTimeline from "../components/ClipTimeline.vue";
import { useClipLabels } from "../labels.ts";
import { overlayToBase64, renderOverlay } from "../overlay.ts";

const DONE_FOR_MS = 2600;
const CONFETTI = 26;
const CONFETTI_COLORS = ["#ffd23f", "#f2f2f3", "#8b8b90"];

const { clip, watermarkByDefault } = defineProps<{ clip: Clip; watermarkByDefault: boolean }>();

const emit = defineEmits<{ deleted: [] }>();

const { t } = useI18n();
const { captionOf, detailsOf, kindLabel, scoreLine } = useClipLabels();
const exportArea = useTemplateRef("exportArea");
const toast = useToast();

const format = ref<ExportFormat>("landscape");
const banner = ref(false);
const watermark = ref(watermarkByDefault);
const start = ref(0);
const end = ref(clip.duration);
const position = ref(0);
const playing = ref(true);
const muted = ref(false);
const overlay = ref<HTMLCanvasElement | null>(null);
const exportState = ref<"busy" | "done" | "idle">("idle");
const progress = ref(0);
const exported = ref<string | null>(null);
const confirmingDelete = ref(false);
const caption = ref(captionOf(clip));

const headline = computed(() => headlineOf(clip));

const formats = computed(() =>
  EXPORT_FORMATS.map((value) => ({ label: t(`export.format.${value}`), value })),
);

const exportLabel = computed(
  () =>
    ({
      busy: t("export.percent", { percent: Math.round(progress.value * 100) }),
      done: t("export.done"),
      idle: t("export.action"),
    })[exportState.value],
);

const markers = computed(() =>
  clip.moments.map((moment) => ({
    at: moment.at,
    kind: moment.kind,
    label: `${kindLabel(moment)} ${moment.player}`,
  })),
);

const content = computed(() => ({
  banner:
    banner.value && headline.value !== null
      ? {
          details: detailsOf(headline.value),
          label: kindLabel(headline.value),
          player: headline.value.player || kindLabel(headline.value),
          score: scoreLine(clip),
        }
      : null,
  watermark: watermark.value,
}));

const hasOverlay = computed(() => content.value.banner !== null || content.value.watermark);

let latestDraw = 0;

const draw = async () => {
  latestDraw += 1;

  const current = latestDraw;
  const rendered = hasOverlay.value ? await renderOverlay(format.value, content.value) : null;

  if (current === latestDraw) {
    overlay.value = rendered;
  }
};

watch([format, content], draw, { immediate: true });

let doneTimer = 0;

const celebrate = () => {
  const area = exportArea.value;

  if (area === null || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  for (let index = 0; index < CONFETTI; index += 1) {
    const piece = document.createElement("i");
    const angle = Math.PI * (1 + Math.random());
    const reach = 60 + Math.random() * 90;

    piece.className = "confetti";
    piece.style.background = CONFETTI_COLORS[index % CONFETTI_COLORS.length] ?? "";
    area.append(piece);

    const flight = piece.animate(
      [
        { opacity: 1, transform: "translate(0, 0) rotate(0)" },
        {
          opacity: 0,
          transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach + 40}px) rotate(${Math.random() * 720}deg)`,
        },
      ],
      { duration: 900 + Math.random() * 400, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );

    flight.addEventListener("finish", () => piece.remove());
  }
};

const save = async () => {
  if (exportState.value === "busy") {
    return;
  }

  clearTimeout(doneTimer);
  exportState.value = "busy";
  progress.value = 0;
  exported.value = null;

  try {
    exported.value = await exportClip({
      clipId: clip.id,
      end: end.value,
      fileLabel: `${headline.value?.player || "clip"}-${headline.value?.kind ?? "play"}-${format.value}`,
      format: format.value,
      overlay: overlay.value === null ? null : overlayToBase64(overlay.value),
      start: start.value,
    });
    exportState.value = "done";
    celebrate();
    doneTimer = window.setTimeout(() => {
      exportState.value = "idle";
    }, DONE_FOR_MS);
  } catch (error) {
    exportState.value = "idle";
    toast.add({ color: "danger", description: String(error), title: t("export.failed") });
  }
};

const copyExport = async () => {
  if (exported.value === null) {
    return;
  }

  try {
    await copyFile(exported.value);
    toast.add({ color: "success", title: t("clip.copied") });
  } catch (error) {
    toast.add({ color: "danger", description: String(error), title: t("clip.copyFailed") });
  }
};

const remove = async () => {
  try {
    await deleteClip(clip.id);
    emit("deleted");
  } catch (error) {
    toast.add({ color: "danger", description: String(error), title: t("clip.deleteFailed") });
  }
};

const copyCaption = async () => {
  await navigator.clipboard.writeText(caption.value);
  toast.add({ color: "success", title: t("export.captionCopied") });
};

const togglePlayback = (event: KeyboardEvent) => {
  if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    playing.value = !playing.value;
  }
};

let stopListening: (() => void) | null = null;

onMounted(async () => {
  addEventListener("keydown", togglePlayback);
  stopListening = await listen<ExportProgress>("export-progress", (event) => {
    if (event.payload.clipId === clip.id) {
      progress.value = event.payload.ratio;
    }
  });
});

onBeforeUnmount(() => {
  removeEventListener("keydown", togglePlayback);
  clearTimeout(doneTimer);
  stopListening?.();
});
</script>

<template>
  <section class="editor">
    <header class="editor__head">
      <SButton variant="tertiary" icon="i-lucide-arrow-left" :label="t('clip.back')" to="#/" />
      <h1 v-if="headline !== null">{{ headline.player || kindLabel(headline) }}</h1>
      <SModal
        v-model:open="confirmingDelete"
        :title="t('clip.deleteTitle')"
        :description="t('clip.deleteHint')"
      >
        <SButton
          class="editor__delete"
          variant="tertiary"
          danger
          icon="i-lucide-trash-2"
          :label="t('clip.delete')"
        />
        <template #footer>
          <SButton
            variant="secondary"
            :label="t('clip.cancel')"
            @click="confirmingDelete = false"
          />
          <SButton danger :label="t('clip.delete')" @click="remove" />
        </template>
      </SModal>
    </header>

    <div class="editor__body">
      <div class="editor__stage">
        <ClipPreview
          v-model:position="position"
          v-model:playing="playing"
          :source="convertFileSrc(clip.videoPath)"
          :poster="convertFileSrc(clip.thumbnailPath)"
          :transition-name="`clip-${clip.id}`"
          :format="format"
          :overlay="overlay"
          :start="start"
          :end="end"
          :muted="muted"
        />
        <div class="editor__transport">
          <SButton
            variant="tertiary"
            :icon="playing ? 'i-lucide-pause' : 'i-lucide-play'"
            :aria-label="playing ? t('clip.pause') : t('clip.play')"
            @click="playing = !playing"
          />
          <SButton
            variant="tertiary"
            :icon="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'"
            :aria-label="muted ? t('clip.unmute') : t('clip.mute')"
            @click="muted = !muted"
          />
          <span class="editor__time">{{ formatTimecode(position) }}</span>
          <span class="editor__length">
            {{ t("clip.selection", { seconds: (end - start).toFixed(1) }) }}
          </span>
        </div>
        <ClipTimeline
          v-model:start="start"
          v-model:end="end"
          v-model:position="position"
          :duration="clip.duration"
          :source="convertFileSrc(clip.videoPath)"
          :markers="markers"
          :start-label="t('clip.trimStart')"
          :end-label="t('clip.trimEnd')"
          :position-label="t('clip.position')"
        />
      </div>

      <aside class="editor__panel">
        <SRadioGroup
          v-model="format"
          class="formats"
          orientation="horizontal"
          :aria-label="t('export.format.label')"
        >
          <SRadio
            v-for="item in formats"
            :key="item.value"
            class="formats__tile"
            :value="item.value"
          >
            <span class="formats__shape" :data-format="item.value" />
            {{ item.label }}
          </SRadio>
        </SRadioGroup>

        <SSwitch v-model="banner" class="editor__switch" :label="t('export.banner')" />
        <SSwitch v-model="watermark" class="editor__switch" :label="t('export.watermark')" />

        <div class="editor__legend">
          <SFormField :label="t('export.caption')">
            <STextarea v-model="caption" class="editor__caption" autoresize :rows="1" />
          </SFormField>
          <SButton
            class="editor__copy"
            variant="tertiary"
            icon="i-lucide-copy"
            :aria-label="t('export.copyCaption')"
            @click="copyCaption"
          />
        </div>

        <div ref="exportArea" class="editor__export">
          <div v-if="exported !== null" class="editor__exported">
            <SButton
              variant="secondary"
              icon="i-lucide-folder-open"
              :label="t('export.reveal')"
              @click="revealItemInDir(exported)"
            />
            <SButton
              variant="secondary"
              icon="i-lucide-copy"
              :aria-label="t('clip.copy')"
              @click="copyExport"
            />
          </div>
          <SButton
            block
            class="go"
            :data-state="exportState"
            :aria-busy="exportState === 'busy'"
            :style="{ '--progress': progress }"
            :label="exportLabel"
            @click="save"
          />
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.editor__head {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px 24px;
}

.editor__exported {
  display: flex;
  gap: 8px;
}

.editor__exported > :first-child {
  flex: 1;
}

.editor__delete {
  margin-inline-start: auto;
}

.sb-button.editor__delete:not(:hover) {
  color: var(--sb-text-muted);
}

.editor__body {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 24px;
  min-height: 0;
  padding: 0 24px 24px;
}

.editor__stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
}

.editor__transport {
  display: flex;
  gap: 8px;
  align-items: center;
}

.editor__time,
.editor__length {
  font-variant-numeric: tabular-nums;
}

.editor__length {
  margin-inline-start: auto;
  color: var(--sb-text-muted);
}

.editor__panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;
  border-radius: var(--sb-radius-surface);
  background: var(--sb-bg-muted);
}

.editor__panel :deep(.sb-textarea__field) {
  background: var(--sb-bg-elevated);
}

.editor__caption {
  display: flex;
}

.editor__caption :deep(textarea) {
  resize: none;
}

.sb-switch.editor__switch {
  display: flex;
  flex-direction: row-reverse;
  justify-content: space-between;
}

.editor__legend {
  position: relative;
}

.editor__legend :deep(.sb-form-field__control) {
  margin-top: 10px;
}

.sb-button.editor__copy {
  position: absolute;
  inset-block-start: -6px;
  inset-inline-end: 0;
  color: var(--sb-text-muted);
}

.editor__export {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: auto;
}

.formats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.formats :deep(.sb-radio.formats__tile) {
  padding: 14px 8px 10px;
  border-radius: var(--sb-radius-surface);
  background: var(--sb-bg-elevated);
  font-size: 12px;
  font-weight: 700;
  transition:
    transform 0.3s var(--clip-spring),
    filter 0.2s,
    color 0.2s,
    background-color 0.2s;
}

.formats :deep(.sb-radio.formats__tile:hover) {
  filter: brightness(0.82);
}

.formats :deep(.sb-radio.formats__tile:active) {
  transform: scale(0.94);
}

.formats :deep(.sb-radio.formats__tile[data-state="checked"]) {
  background: var(--sb-bg-accented);
}

.formats :deep(.sb-radio__label) {
  gap: 8px;
  align-items: center;
  height: 78px;
  justify-content: flex-end;
}

.formats__shape {
  position: relative;
  width: 25px;
  height: 44px;
  overflow: hidden;
  border-radius: 6px;
  background: currentcolor;
  opacity: 0.35;
  transition:
    transform 0.4s var(--clip-spring),
    opacity 0.2s;
}

.formats__shape[data-format="landscape"] {
  width: 58px;
  height: 33px;
  margin-bottom: 5px;
}

.formats__shape[data-format="verticalFit"] {
  --roll-from: 46%;
  --roll-to: 34%;
  background: color-mix(in srgb, currentcolor 30%, transparent);
}

.formats__shape[data-format="verticalFit"]::before {
  position: absolute;
  inset-block: 15px;
  inset-inline: 0;
  background: currentcolor;
  content: "";
}

.formats__shape::after {
  position: absolute;
  inset-block-start: var(--roll-from, 55%);
  inset-inline-start: 20%;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sb-bg);
  content: "";
}

.formats :deep(.formats__tile[data-state="checked"] .formats__shape) {
  opacity: 1;
  transform: scale(1.12);
}

.formats :deep(.formats__tile[data-state="checked"] .formats__shape)::after {
  animation: shape-roll 1.4s ease-in-out infinite alternate;
}

@keyframes shape-roll {
  to {
    inset-block-start: var(--roll-to, 25%);
    inset-inline-start: 65%;
  }
}

.sb-button.go {
  --edge: var(--clip-accent-edge);
  position: relative;
  height: 2.75rem;
  margin-bottom: 5px;
  overflow: hidden;
  border-radius: var(--sb-radius-surface);
  background: var(--clip-accent);
  box-shadow: 0 5px 0 var(--edge);
  color: var(--sb-bg);
  font-size: 14px;
  font-weight: 800;
}

.sb-button.go:enabled:hover {
  filter: brightness(0.82);
}

.sb-button.go:is(:enabled:active, [data-state="busy"]) {
  box-shadow: 0 1px 0 var(--edge);
  transform: translateY(4px);
}

/* The stripes are the one gradient of the app: they show the export filling up. */
.go::before {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(-45deg, #fff 0 12px, #ffe68a 12px 24px);
  background-size: 34px 100%;
  content: "";
  opacity: 0;
  transform: scaleX(var(--progress));
  transform-origin: left;
  transition: transform 0.2s linear;
  animation: go-stripes 0.5s linear infinite;
}

.go[data-state="busy"]::before {
  opacity: 1;
}

@keyframes go-stripes {
  to {
    background-position: 34px 0;
  }
}

.go :deep(.sb-button__label) {
  position: relative;
}

.sb-button.go[data-state="done"] {
  --edge: #9a9aa0;
  background: var(--sb-text-highlighted);
}

.go[data-state="done"] :deep(.sb-button__label) {
  animation: go-pop 0.5s var(--clip-spring);
}

@keyframes go-pop {
  from {
    transform: scale(0.5);
  }
}

.editor__export :deep(.confetti) {
  position: absolute;
  inset-block-end: 30px;
  inset-inline-start: 50%;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  pointer-events: none;
}
</style>
