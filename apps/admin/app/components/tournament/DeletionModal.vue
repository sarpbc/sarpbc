<script setup lang="ts">
import type { CompetitionDeletionPreview, CompetitionDeletionSummary } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

interface CompetitionDeletionTarget {
  kind: "tournament" | "event";
  id: string;
}

const target = defineModel<CompetitionDeletionTarget | null>("target", { required: true });

const emit = defineEmits<{ deleted: [summary: CompetitionDeletionSummary] }>();

const reportError = useReportError();
const preview = shallowRef<CompetitionDeletionPreview | null>(null);
const loadError = shallowRef<unknown>(null);
const isLoading = ref(false);
const isDeleting = ref(false);
const shownKind = ref<CompetitionDeletionTarget["kind"]>("tournament");

const SUMMARY_KEYS = [
  "events",
  "stages",
  "matches",
  "games",
  "replays",
  "gameStats",
  "lineups",
  "participants",
  "prizes",
  "awards",
  "streams",
  "viewerships",
  "picks",
  "comments",
  "statsImports",
  "circuitEntries",
] as const satisfies readonly (keyof CompetitionDeletionSummary)[];

const load = async () => {
  const item = target.value;

  if (item === null) {
    return;
  }

  isLoading.value = true;
  loadError.value = null;
  preview.value = null;

  try {
    preview.value =
      item.kind === "event"
        ? await getEventDeletionSummary(item.id)
        : await getTournamentDeletionSummary(item.id);
  } catch (error) {
    loadError.value = error;
  } finally {
    isLoading.value = false;
  }
};

watch(
  target,
  async (item) => {
    if (item !== null) {
      shownKind.value = item.kind;
      await load();
    }
  },
  { immediate: true },
);

const rows = computed(() => {
  const summary = preview.value?.summary;

  return summary
    ? SUMMARY_KEYS.flatMap((key) => (summary[key] > 0 ? [{ count: summary[key], key }] : []))
    : [];
});

const open = computed({
  get: () => target.value !== null,
  set: (value) => {
    if (!value) {
      target.value = null;
    }
  },
});

const confirm = async () => {
  const item = target.value;
  const summary = preview.value?.summary;

  if (item === null || !summary) {
    return;
  }

  isDeleting.value = true;

  try {
    await (item.kind === "event" ? deleteEvent(item.id) : deleteTournament(item.id));
    target.value = null;
    emit("deleted", summary);
  } catch (error) {
    reportError(error);
  } finally {
    isDeleting.value = false;
  }
};
</script>

<template>
  <SModal
    v-model:open="open"
    :title="$t(`page.tournaments.deletion.title.${shownKind}`)"
    :dismissible="!isDeleting"
  >
    <template #body>
      <div v-if="isLoading" class="space-y-2" :aria-label="$t('page.tournaments.deletion.loading')">
        <SSkeleton class="h-5 w-2/3" />
        <SSkeleton class="h-24 w-full" />
      </div>
      <SErrorState
        v-else-if="loadError !== null || !preview"
        :message="getApiErrorMessage(loadError) ?? $t('page.tournaments.deletion.loadError')"
        @retry="load()"
      />
      <div v-else class="space-y-3">
        <p>
          {{ $t(`page.tournaments.deletion.confirm.${shownKind}`, { name: preview.name }) }}
        </p>
        <dl v-if="rows.length > 0" class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          <template v-for="row in rows" :key="row.key">
            <dt class="text-muted">{{ $t(`page.tournaments.deletion.summary.${row.key}`) }}</dt>
            <dd class="text-right tabular-nums">{{ row.count }}</dd>
          </template>
        </dl>
        <p class="text-sm text-muted">{{ $t("page.tournaments.deletion.kept") }}</p>
        <p v-if="preview.excludedFromSync" class="text-sm text-muted">
          {{ $t("page.tournaments.deletion.excluded") }}
        </p>
      </div>
    </template>
    <template #footer>
      <SButton
        icon="i-fluent-delete-24-regular"
        danger
        :label="$t(`page.tournaments.deletion.action.${shownKind}`)"
        :loading="isDeleting"
        :disabled="!preview"
        @click="confirm"
      />
      <SButton
        variant="secondary"
        :label="$t('common.cancel')"
        :disabled="isDeleting"
        @click="open = false"
      />
    </template>
  </SModal>
</template>
