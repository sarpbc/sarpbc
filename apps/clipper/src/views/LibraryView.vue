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
  Skeleton as SSkeleton,
  Tooltip as STooltip,
  useToast,
} from "@sarpbc/design";
import { listen } from "@tauri-apps/api/event";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { computed, nextTick, onBeforeUnmount, onMounted } from "vue";
import { useI18n } from "vue-i18n";

import { useClipActions } from "../actions.ts";
import { exportMontage } from "../api.ts";
import type { Clip } from "../api.ts";
import { formatAgo, headlineOf, playKindOf } from "../clip.ts";
import ClipCard from "../components/ClipCard.vue";
import DeleteClipModal from "../components/DeleteClipModal.vue";
import PlayIcon from "../components/PlayIcon.vue";
import { useClipLabels } from "../labels.ts";

const DAY_GOALS = 10;

const { clips, failed } = defineProps<{
  clips: readonly Clip[] | null;
  failed: boolean;
}>();

const emit = defineEmits<{ deleted: [id: string]; retry: [] }>();

const { locale, t } = useI18n();

const { modeLabel, playLabel } = useClipLabels();

const openedAt = Date.now();
const toast = useToast();
const { remove: removeClip } = useClipActions();
const entering = ref(firstVisit);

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

const startOfToday = new Date(openedAt).setHours(0, 0, 0, 0);

const todaysGoals = computed(() =>
  (clips ?? [])
    .filter((clip) => clip.createdAt >= startOfToday && headlineOf(clip)?.kind === "goal")
    .toSorted((left, right) => right.interest - left.interest)
    .slice(0, DAY_GOALS)
    .toSorted((left, right) => left.createdAt - right.createdAt),
);

const montage = ref<{ id: string; ratio: number } | null>(null);

const progressOf = (id: string) =>
  montage.value?.id === id
    ? t("export.percent", { percent: Math.round(montage.value.ratio * 100) })
    : undefined;

const assemble = async (id: string, fileLabel: string, parts: readonly Clip[]) => {
  if (montage.value !== null) {
    return;
  }

  montage.value = { id, ratio: 0 };

  try {
    const file = await exportMontage({ clipIds: parts.map((clip) => clip.id), fileLabel });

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

  if (await removeClip(clip.id)) {
    emit("deleted", clip.id);
  }
};

const views = computed(() => [
  { icon: "i-lucide-rows-3", label: t("library.byMatch"), value: "matches" },
  { icon: "i-lucide-layout-grid", label: t("library.list"), value: "list" },
]);

const orders = computed(() => [
  { icon: "i-lucide-clock", label: t("library.newest"), value: "newest" },
  { icon: "i-lucide-trophy", label: t("library.best"), value: "best" },
]);

let running: ViewTransition | null = null;

const change = async (apply: () => void) => {
  entering.value = false;
  document.documentElement.dataset.filtering = "";

  const transition = document.startViewTransition(async () => {
    apply();
    await nextTick();
  });

  running = transition;
  await transition.finished;

  if (running === transition) {
    delete document.documentElement.dataset.filtering;
  }
};

const setKind = (kind: Filter, shown: boolean) =>
  change(() => {
    kinds.value = FILTERS.filter((candidate) =>
      candidate === kind ? shown : kinds.value.includes(candidate),
    );
  });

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

const chronologicalByMatch = computed(() => {
  const byMatch = new Map<string, Clip[]>();

  for (const clip of (clips ?? []).toSorted((left, right) => left.createdAt - right.createdAt)) {
    const group = byMatch.get(clip.matchId);

    if (group === undefined) {
      byMatch.set(clip.matchId, [clip]);
    } else {
      group.push(clip);
    }
  }

  return byMatch;
});

const matches = computed(() => {
  const groups = new Map<string, Match>();

  for (const [position, clip] of shown.value.entries()) {
    const own = clip.localTeam === 1 ? 1 : 0;

    const group = groups.get(clip.matchId) ?? {
      ago: formatAgo(locale.value, clip.createdAt, openedAt),
      chronological: chronologicalByMatch.value.get(clip.matchId) ?? [],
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
      <div v-if="clips !== null && clips.length > 0" class="library__bar">
        <div class="library__choice pill-track" role="group" :aria-label="t('library.view')">
          <STooltip v-for="item in views" :key="item.value" side="bottom" :text="item.label">
            <SButton
              variant="tertiary"
              :icon="item.icon"
              :aria-label="item.label"
              :aria-pressed="view === item.value"
              @click="
                change(() => {
                  view = item.value;
                })
              "
            />
          </STooltip>
        </div>
        <div class="library__kinds" role="group" :aria-label="t('library.kinds')">
          <STooltip v-for="kind in FILTERS" :key="kind" side="bottom" :text="playLabel(kind)">
            <SCheckbox
              :data-kind="kind"
              :model-value="kinds.includes(kind)"
              @update:model-value="setKind(kind, $event === true)"
            >
              <PlayIcon :kind="kind" />
              <span class="library__hidden">{{ playLabel(kind) }}</span>
            </SCheckbox>
          </STooltip>
        </div>
        <div class="library__choice pill-track" role="group" :aria-label="t('library.order')">
          <STooltip v-for="item in orders" :key="item.value" side="bottom" :text="item.label">
            <SButton
              variant="tertiary"
              :icon="item.icon"
              :aria-label="item.label"
              :aria-pressed="order === item.value"
              @click="
                change(() => {
                  order = item.value;
                })
              "
            />
          </STooltip>
        </div>
      </div>
      <STooltip v-if="todaysGoals.length > 1" side="bottom" :text="t('montage.todayHint')">
        <SButton
          variant="tertiary"
          icon="i-lucide-clapperboard"
          :disabled="montage !== null"
          :label="progressOf('today') ?? t('montage.today')"
          @click="assemble('today', 'goals-of-the-day', todaysGoals)"
        />
      </STooltip>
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
          <h2 class="library__score" :style="{ viewTransitionName: `match-${match.id}` }">
            {{ match.score }}
            <span v-if="match.mode !== ''" class="library__mode">{{ match.mode }}</span>
            <small>{{ match.ago }}</small>
            <STooltip v-if="match.chronological.length > 1" side="left" :text="t('montage.match')">
              <SButton
                class="library__montage"
                variant="tertiary"
                icon="i-lucide-clapperboard"
                :disabled="montage !== null"
                :label="progressOf(match.id)"
                :aria-label="t('montage.match')"
                @click="assemble(match.id, 'highlights', match.chronological)"
              />
            </STooltip>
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

    <DeleteClipModal v-model:open="confirming" @confirm="remove" />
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

.library__bar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-inline-start: auto;
}

.library__choice,
.library__kinds {
  display: flex;
  gap: 2px;
}

.library__kinds {
  padding: 3px;
  border-radius: 999px;
  background: var(--sb-bg-muted);
}

.library__choice :deep(.sb-button) {
  width: 2.25rem;
  height: 1.625rem;
}

.library__kinds :deep(.sb-checkbox) {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 2.25rem;
  height: 1.625rem;
  border-radius: 999px;
  background: var(--kind);
  transition:
    opacity 0.2s,
    background-color 0.2s;
}

.library__kinds :deep(.sb-checkbox:has([data-state="unchecked"])) {
  background: transparent;
  opacity: 0.4;
}

.library__kinds :deep(.play-icon) {
  color: var(--sb-bg);
}

.library__kinds :deep(.sb-checkbox:has([data-state="unchecked"]) .play-icon) {
  color: var(--sb-text-highlighted);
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
  cursor: pointer;
}

.library__hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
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
