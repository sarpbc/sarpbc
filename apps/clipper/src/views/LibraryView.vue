<script lang="ts">
// WARNING: the cards rise in once per launch; coming back from a clip or the settings, they are already there.
let firstVisit = true;
</script>

<script setup lang="ts">
import {
  Button as SButton,
  EmptyState as SEmptyState,
  ErrorState as SErrorState,
  Modal as SModal,
  Skeleton as SSkeleton,
  Tabs as STabs,
  useToast,
} from "@sarpbc/design";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { deleteClip } from "../api.ts";
import type { Clip } from "../api.ts";
import { formatAgo } from "../clip.ts";
import ClipCard from "../components/ClipCard.vue";
import { useClipLabels } from "../labels.ts";

const { clips, failed } = defineProps<{
  clips: readonly Clip[] | null;
  failed: boolean;
}>();

const emit = defineEmits<{ deleted: []; retry: [] }>();

const { locale, t } = useI18n();

const { modeLabel } = useClipLabels();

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

const order = ref("newest");

const orders = computed(() => [
  { label: t("library.newest"), value: "newest" },
  { label: t("library.best"), value: "best" },
]);

const sorted = computed(() =>
  order.value === "best"
    ? (clips ?? []).toSorted((left, right) => right.interest - left.interest)
    : (clips ?? []),
);

interface Match {
  ago: string;
  clips: { clip: Clip; order: number }[];
  id: string;
  mode: string;
  score: string;
}

const matches = computed(() => {
  const groups = new Map<string, Match>();

  for (const [position, clip] of (clips ?? []).entries()) {
    const own = clip.localTeam === 1 ? 1 : 0;

    const group = groups.get(clip.matchId) ?? {
      ago: formatAgo(locale.value, clip.createdAt, openedAt),
      clips: [],
      id: clip.matchId,
      mode: modeLabel(clip),
      score: t("library.score", { other: clip.finalScore[1 - own], own: clip.finalScore[own] }),
    };

    group.clips.push({ clip, order: position });
    groups.set(clip.matchId, group);
  }

  return [...groups.values()];
});
</script>

<template>
  <section class="library" :data-entering="entering || undefined">
    <header class="library__head">
      <h1>{{ t("library.title") }}</h1>
      <STabs
        v-if="clips !== null && clips.length > 1"
        v-model="order"
        class="library__order"
        variant="subtle"
        :items="orders"
        :ariaLabel="t('library.order')"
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

    <div v-else-if="order === 'best'" class="library__grid">
      <ClipCard
        v-for="(clip, index) in sorted"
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

.library__order {
  margin-inline-start: auto;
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
  align-items: baseline;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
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
