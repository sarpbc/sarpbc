<script lang="ts">
import { ref } from "vue";

// WARNING: the cards rise in once per launch; coming back from a clip or the settings, they are already there.
let firstVisit = true;

const FILTERS = ["goal", "save", "assist"] as const;

type Filter = (typeof FILTERS)[number];

// WARNING: kept outside the component so the choices survive a visit to a clip or the settings.
const view = ref("matches");
const order = ref("newest");
const kinds = ref<readonly Filter[]>(FILTERS);
</script>

<script setup lang="ts">
import {
  Button as SButton,
  Checkbox as SCheckbox,
  EmptyState as SEmptyState,
  ErrorState as SErrorState,
  Modal as SModal,
  Popover as SPopover,
  Skeleton as SSkeleton,
  Tabs as STabs,
  useToast,
} from "@sarpbc/design";
import { listen } from "@tauri-apps/api/event";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useI18n } from "vue-i18n";

import { deleteClip, exportMontage } from "../api.ts";
import type { Clip } from "../api.ts";
import { formatAgo, headlineOf, playKindOf } from "../clip.ts";
import ClipCard from "../components/ClipCard.vue";
import PlayIcon from "../components/PlayIcon.vue";
import { useClipLabels } from "../labels.ts";
import { overlayToBase64, renderOverlay } from "../overlay.ts";

const DAY_GOALS = 10;

const { clips, failed, watermark } = defineProps<{
  clips: readonly Clip[] | null;
  failed: boolean;
  watermark: boolean;
}>();

const emit = defineEmits<{ deleted: []; retry: [] }>();

const { locale, t } = useI18n();

const { modeLabel, playLabel } = useClipLabels();

const openedAt = Date.now();
const toast = useToast();
const entering = firstVisit;

firstVisit = false;

const doomed = ref<Clip | null>(null);

const confirming = computed({
  get: () => doomed.value !== null,
  set: (open) => {
    if (!open) {
      doomed.value = null;
    }
  },
});

const todaysGoals = computed(() => {
  const today = new Date(openedAt).toDateString();

  return (clips ?? [])
    .filter(
      (clip) =>
        new Date(clip.createdAt).toDateString() === today && headlineOf(clip)?.kind === "goal",
    )
    .toSorted((left, right) => right.interest - left.interest)
    .slice(0, DAY_GOALS)
    .toSorted((left, right) => left.createdAt - right.createdAt);
});

const montage = ref<{ id: string; ratio: number } | null>(null);

const montageLabel = (id: string, idle: string) =>
  montage.value?.id === id
    ? t("export.percent", { percent: Math.round(montage.value.ratio * 100) })
    : idle;

const assemble = async (id: string, fileLabel: string, parts: readonly Clip[]) => {
  if (montage.value !== null) {
    return;
  }

  montage.value = { id, ratio: 0 };

  try {
    const overlay = watermark
      ? overlayToBase64(await renderOverlay("landscape", { banner: null, watermark: true }))
      : null;

    const file = await exportMontage({ clipIds: parts.map((clip) => clip.id), fileLabel, overlay });

    toast.add({ color: "success", title: t("export.done") });
    await revealItemInDir(file);
  } catch (error) {
    toast.add({ color: "danger", description: String(error), title: t("montage.failed") });
  } finally {
    montage.value = null;
  }
};

let stopListening: (() => void) | null = null;

onMounted(async () => {
  stopListening = await listen<number>("montage-progress", (event) => {
    if (montage.value !== null) {
      montage.value = { ...montage.value, ratio: event.payload };
    }
  });
});

onBeforeUnmount(() => {
  stopListening?.();
});

const remove = async () => {
  const clip = doomed.value;

  if (clip === null) {
    return;
  }

  doomed.value = null;

  try {
    await deleteClip(clip.id);
    emit("deleted");
  } catch (error) {
    toast.add({ color: "danger", description: String(error), title: t("clip.deleteFailed") });
  }
};

const views = computed(() => [
  { icon: "i-lucide-rows-3", label: t("library.byMatch"), value: "matches" },
  { icon: "i-lucide-layout-grid", label: t("library.list"), value: "list" },
]);

const orders = computed(() => [
  { label: t("library.newest"), value: "newest" },
  { label: t("library.best"), value: "best" },
]);

const setKind = (kind: Filter, shown: boolean) => {
  kinds.value = FILTERS.filter((candidate) =>
    candidate === kind ? shown : kinds.value.includes(candidate),
  );
};

const passes = (clip: Clip) => {
  const kind = playKindOf(clip);

  if (kind === null || kind === "manual") {
    return true;
  }

  return kinds.value.includes(kind === "epicSave" ? "save" : kind);
};

const shown = computed(() => {
  const kept = (clips ?? []).filter(passes);

  return order.value === "best"
    ? kept.toSorted((left, right) => right.interest - left.interest)
    : kept.toSorted((left, right) => right.createdAt - left.createdAt);
});

interface Match {
  ago: string;
  chronological: Clip[];
  clips: { clip: Clip; order: number }[];
  id: string;
  latest: number;
  mode: string;
  score: string;
}

const matches = computed(() => {
  const groups = new Map<string, Match>();

  for (const [position, clip] of shown.value.entries()) {
    const own = clip.localTeam === 1 ? 1 : 0;

    const group = groups.get(clip.matchId) ?? {
      ago: formatAgo(locale.value, clip.createdAt, openedAt),
      chronological: (clips ?? [])
        .filter((candidate) => candidate.matchId === clip.matchId)
        .toSorted((left, right) => left.createdAt - right.createdAt),
      clips: [],
      id: clip.matchId,
      latest: 0,
      mode: modeLabel(clip),
      score: t("library.score", { other: clip.finalScore[1 - own], own: clip.finalScore[own] }),
    };

    group.clips.push({ clip, order: position });
    group.latest = Math.max(group.latest, clip.createdAt);
    groups.set(clip.matchId, group);
  }

  return [...groups.values()].toSorted((left, right) => right.latest - left.latest);
});
</script>

<template>
  <section class="library" :data-entering="entering || undefined">
    <header class="library__head">
      <h1>{{ t("library.title") }}</h1>
      <SPopover v-if="clips !== null && clips.length > 0" align="end">
        <SButton
          class="library__filter"
          variant="tertiary"
          icon="i-lucide-sliders-horizontal"
          :data-active="kinds.length < FILTERS.length || undefined"
          :aria-label="t('library.filters')"
        />
        <template #content>
          <div class="library__panel">
            <div class="library__option">
              <span>{{ t("library.view") }}</span>
              <div class="library__views" role="group" :aria-label="t('library.view')">
                <SButton
                  v-for="item in views"
                  :key="item.value"
                  variant="tertiary"
                  :icon="item.icon"
                  :aria-label="item.label"
                  :aria-pressed="view === item.value"
                  @click="view = item.value"
                />
              </div>
            </div>
            <div class="library__option">
              <span>{{ t("library.kinds") }}</span>
              <div class="library__kinds" role="group" :aria-label="t('library.kinds')">
                <SCheckbox
                  v-for="kind in FILTERS"
                  :key="kind"
                  :data-kind="kind"
                  :model-value="kinds.includes(kind)"
                  @update:model-value="setKind(kind, $event === true)"
                >
                  <PlayIcon :kind="kind" />
                  {{ playLabel(kind) }}
                </SCheckbox>
              </div>
            </div>
            <div class="library__option">
              <span>{{ t("library.order") }}</span>
              <STabs
                v-model="order"
                variant="subtle"
                :items="orders"
                :ariaLabel="t('library.order')"
              />
            </div>
          </div>
        </template>
      </SPopover>
      <SButton
        v-if="todaysGoals.length > 1"
        variant="secondary"
        icon="i-lucide-film"
        :disabled="montage !== null"
        :label="montageLabel('today', t('montage.today'))"
        @click="assemble('today', 'goals-of-the-day', todaysGoals)"
      />
    </header>

    <SErrorState v-if="failed" :message="t('library.loadFailed')" @retry="emit('retry')" />

    <div v-else-if="clips === null" class="library__grid" aria-busy="true">
      <SSkeleton v-for="index in 8" :key="index" class="library__skeleton" />
    </div>

    <SEmptyState
      v-else-if="clips.length === 0"
      icon="i-lucide-clapperboard"
      :title="t('library.empty')"
      :hint="t('library.emptyHint')"
    />

    <template v-else>
      <p v-if="shown.length === 0" class="library__none">{{ t("library.noneShown") }}</p>

      <div v-else-if="view === 'list'" class="library__grid">
        <ClipCard
          v-for="(clip, index) in shown"
          :key="clip.id"
          :clip="clip"
          :order="index"
          @remove="doomed = clip"
        />
      </div>

      <template v-else>
        <section v-for="match in matches" :key="match.id" class="library__match">
          <h2 class="library__score">
            {{ match.score }}
            <span v-if="match.mode !== ''" class="library__mode">{{ match.mode }}</span>
            <small>{{ match.ago }}</small>
            <SButton
              v-if="match.chronological.length > 1"
              class="library__montage"
              variant="tertiary"
              icon="i-lucide-film"
              :disabled="montage !== null"
              :label="montageLabel(match.id, t('montage.match'))"
              @click="assemble(match.id, 'highlights', match.chronological)"
            />
          </h2>
          <div class="library__grid">
            <ClipCard
              v-for="entry in match.clips"
              :key="entry.clip.id"
              :clip="entry.clip"
              :order="entry.order"
              @remove="doomed = entry.clip"
            />
          </div>
        </section>
      </template>
    </template>

    <SModal
      v-model:open="confirming"
      :title="t('clip.deleteTitle')"
      :description="t('clip.deleteHint')"
    >
      <template #footer>
        <SButton variant="secondary" :label="t('clip.cancel')" @click="doomed = null" />
        <SButton danger :label="t('clip.delete')" @click="remove" />
      </template>
    </SModal>
  </section>
</template>

<style scoped>
.library {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
}

.library__head {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 28px;
}

.library__head :deep(.library__filter) {
  margin-inline-start: auto;
}

.library__head :deep(.library__filter[data-active]) {
  background: var(--sb-text-highlighted);
  color: var(--sb-bg);
}

.library__panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.library__option {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
  color: var(--sb-text-muted);
  font-size: 12.5px;
  font-weight: 600;
}

.library__views {
  display: flex;
  gap: 2px;
  align-self: flex-start;
  padding: 3px;
  border-radius: 999px;
  background: var(--sb-bg-muted);
}

.library__views :deep(.sb-button) {
  width: 2.5rem;
  height: 1.75rem;
  border-radius: 999px;
  color: var(--sb-text-muted);
}

.library__views :deep(.sb-button[aria-pressed="true"]) {
  background: var(--sb-text-highlighted);
  color: var(--sb-bg);
}

.library__kinds {
  display: flex;
  gap: 6px;
}

.library__kinds :deep(.sb-checkbox) {
  position: relative;
  padding: 5px 12px 5px 8px;
  border-radius: 999px;
  background: var(--sb-bg-muted);
  color: var(--sb-text-highlighted);
  font-size: 13px;
  font-weight: 600;
  transition:
    opacity 0.2s,
    filter 0.2s;
}

.library__kinds :deep(.sb-checkbox:hover) {
  filter: brightness(0.82);
}

.library__kinds :deep(.sb-checkbox:has([data-state="unchecked"])) {
  opacity: 0.4;
}

.library__kinds :deep(.sb-checkbox__box) {
  position: absolute;
  inset: 0;
  width: auto;
  height: auto;
  opacity: 0;
}

.library__kinds :deep(.sb-checkbox__label) {
  display: flex;
  gap: 6px;
  align-items: center;
  cursor: pointer;
}

.library__none {
  padding-block: 48px;
  color: var(--sb-text-muted);
  text-align: center;
}

.library__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 20px 12px;
  perspective: 900px;
}

.library__match {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
}

.library__score {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.library__montage {
  margin-inline-start: auto;
}

.library__mode {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--sb-bg-muted);
  font-size: 12px;
  font-weight: 600;
}

.library__score small {
  color: var(--sb-text-muted);
  font-size: 12.5px;
  font-weight: 500;
}

.library[data-entering] :deep(.card) {
  animation: card-rise 0.6s var(--clip-spring) backwards;
}

@keyframes card-rise {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.96);
  }
}

.library__skeleton {
  aspect-ratio: 16 / 9;
  border-radius: var(--sb-radius-surface);
}
</style>
