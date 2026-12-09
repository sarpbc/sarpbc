<script lang="ts" setup>
import { useIntervalFn } from "@vueuse/core";

const POLL_MS = 3000;

const { eventId } = defineProps<{ eventId: string }>();

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();

const group = ref("");
const saving = ref(false);
const requesting = ref(false);

const {
  data: sync,
  pending,
  error,
  refresh,
} = await useLazyAsyncData(
  () => `admin-event-${eventId}-stats-sync`,
  () => getEventStatsSync(eventId),
  { server: false, watch: [() => eventId] },
);

const groupId = computed(() => sync.value?.groupId ?? null);

watch(groupId, (value) => (group.value = value ?? ""), { immediate: true });

const latest = computed(() => sync.value?.imports[0] ?? null);

const active = computed(
  () => latest.value?.status === "pending" || latest.value?.status === "running",
);

const poll = useIntervalFn(() => refresh(), POLL_MS, { immediate: false });

watch(active, (isActive) => (isActive ? poll.resume() : poll.pause()), { immediate: true });

const changed = computed(() => group.value.trim() !== "" && group.value.trim() !== groupId.value);

const saveGroup = async (value: string | null) => {
  saving.value = true;

  try {
    sync.value = await setEventStatsGroup(eventId, value);
    toast.add({
      color: "success",
      title: t(
        value === null ? "page.tournaments.statsSync.cleared" : "page.tournaments.statsSync.saved",
      ),
    });
  } catch (saveError) {
    reportError(saveError, t("page.tournaments.statsSync.saveError"));
  } finally {
    saving.value = false;
  }
};

const importNow = async () => {
  requesting.value = true;

  try {
    await requestEventStatsImport(eventId);
    await refresh();
    toast.add({ color: "success", title: t("page.tournaments.statsImport.started") });
  } catch (requestError) {
    reportError(requestError, t("page.tournaments.statsImport.startError"));
  } finally {
    requesting.value = false;
  }
};
</script>

<template>
  <section class="flex max-w-2xl flex-col gap-3">
    <div class="flex flex-col gap-1">
      <h2 class="text-sm font-semibold">{{ t("page.tournaments.statsSync.title") }}</h2>
      <p class="text-sm text-muted">{{ t("page.tournaments.statsSync.hint") }}</p>
    </div>

    <p v-if="pending && !sync" class="text-sm text-muted" aria-live="polite">
      {{ t("page.tournaments.statsImport.loading") }}
    </p>

    <div v-else-if="error && !sync" class="flex flex-col items-start gap-2">
      <p class="text-sm text-error">{{ t("page.tournaments.statsImport.loadError") }}</p>
      <SButton
        variant="secondary"
        size="sm"
        :label="t('page.tournaments.statsImport.retry')"
        @click="refresh()"
      />
    </div>

    <template v-else>
      <form
        class="flex flex-col gap-2 sm:flex-row sm:items-end"
        @submit.prevent="saveGroup(group.trim())"
      >
        <SFormField :label="t('page.tournaments.statsImport.group')" class="flex-1">
          <SInput
            v-model="group"
            :placeholder="t('page.tournaments.statsImport.groupPlaceholder')"
            :disabled="saving"
            class="w-full"
          />
        </SFormField>
        <SButton
          type="submit"
          icon="i-fluent-save-24-regular"
          :loading="saving"
          :disabled="!changed"
          :label="t('page.tournaments.statsSync.save')"
        />
      </form>

      <div v-if="groupId" class="flex flex-wrap items-center gap-2">
        <SLink
          :to="`https://ballchasing.com/group/${groupId}`"
          target="_blank"
          rel="noopener noreferrer"
          class="text-sm"
        >
          {{ t("page.tournaments.statsSync.open") }}
        </SLink>
        <SButton
          variant="secondary"
          size="sm"
          icon="i-fluent-arrow-download-24-regular"
          :loading="requesting"
          :disabled="active"
          :label="t('page.tournaments.statsSync.importNow')"
          @click="importNow"
        />
        <SButton
          variant="tertiary"
          size="sm"
          danger
          icon="i-fluent-delete-24-regular"
          :disabled="saving"
          :label="t('page.tournaments.statsSync.clear')"
          @click="saveGroup(null)"
        />
      </div>

      <p v-if="!latest" class="text-sm text-muted">
        {{ t("page.tournaments.statsImport.empty") }}
      </p>

      <TournamentStatsImportSummary
        v-else
        :stats-import="latest"
        :items="latest.items"
        aria-live="polite"
      />
    </template>
  </section>
</template>
