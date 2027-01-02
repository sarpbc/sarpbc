<script lang="ts" setup>
import type { ReplayAnalysisStatus } from "@sarpbc/types";
import { useIntervalFn } from "@vueuse/core";

const POLL_MS = 10_000;

const { eventId } = defineProps<{ eventId: string }>();

const { t, locale } = useI18n();
const toast = useToast();
const reportError = useReportError();

const queueing = ref<"queue" | "reanalyse" | null>(null);

const {
  data: analysis,
  pending,
  error,
  refresh,
} = await useLazyAsyncData(
  () => `admin-event-${eventId}-replay-analysis`,
  () => getEventReplayAnalysis(eventId),
  { server: false, watch: [() => eventId] },
);

const STATUSES = [
  "queued",
  "running",
  "done",
  "failed",
] as const satisfies readonly ReplayAnalysisStatus[];

const counts = computed(() => {
  const current = analysis.value;

  return current
    ? [
        { key: "notQueued", value: current.notQueued },
        ...STATUSES.map((status) => ({ key: status, value: current.counts[status] })),
      ]
    : [];
});

const failures = computed(() => analysis.value?.failures ?? []);

const replayUrl = (ballchasingId: string) => `https://ballchasing.com/replay/${ballchasingId}`;

const active = computed(
  () => (analysis.value?.counts.queued ?? 0) + (analysis.value?.counts.running ?? 0) > 0,
);

const poll = useIntervalFn(() => refresh(), POLL_MS, { immediate: false });

watch(active, (isActive) => (isActive ? poll.resume() : poll.pause()), { immediate: true });

const megabytes = computed(() =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
    (analysis.value?.storedBytes ?? 0) / 1_000_000,
  ),
);

const queue = async (reanalyse: boolean) => {
  queueing.value = reanalyse ? "reanalyse" : "queue";

  try {
    analysis.value = await queueEventReplayAnalysis(eventId, reanalyse);
    toast.add({ color: "success", title: t("page.tournaments.replayAnalysis.queued") });
  } catch (queueError) {
    reportError(queueError, t("page.tournaments.replayAnalysis.queueError"));
  } finally {
    queueing.value = null;
  }
};
</script>

<template>
  <section class="flex max-w-2xl flex-col gap-3">
    <div class="flex flex-col gap-1">
      <h2 class="text-sm font-medium">{{ t("page.tournaments.replayAnalysis.title") }}</h2>
      <p class="text-sm text-muted">{{ t("page.tournaments.replayAnalysis.hint") }}</p>
    </div>

    <p v-if="pending && !analysis" class="text-sm text-muted" aria-live="polite">
      {{ t("page.tournaments.replayAnalysis.loading") }}
    </p>

    <div v-else-if="error && !analysis" class="flex flex-col items-start gap-2">
      <p class="text-sm text-error">{{ t("page.tournaments.replayAnalysis.loadError") }}</p>
      <SButton
        variant="secondary"
        size="sm"
        :label="t('page.tournaments.replayAnalysis.retry')"
        @click="refresh()"
      />
    </div>

    <p v-else-if="!analysis || analysis.replays === 0" class="text-sm text-muted">
      {{ t("page.tournaments.replayAnalysis.empty") }}
    </p>

    <template v-else>
      <dl class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5" aria-live="polite">
        <div
          v-for="{ key, value } in counts"
          :key="key"
          class="rounded-surface bg-elevated px-3 py-2"
        >
          <dt class="text-muted">{{ t(`page.tournaments.replayAnalysis.counts.${key}`) }}</dt>
          <dd class="text-lg font-medium tabular-nums">{{ value }}</dd>
        </div>
      </dl>

      <p class="text-sm text-muted">
        {{
          t(
            "page.tournaments.replayAnalysis.stored",
            { files: analysis.storedFiles, size: megabytes },
            analysis.storedFiles,
          )
        }}
      </p>

      <div class="flex flex-wrap items-center gap-2">
        <SButton
          variant="secondary"
          size="sm"
          icon="i-fluent-play-24-regular"
          :loading="queueing === 'queue'"
          :disabled="queueing !== null || analysis.notQueued + analysis.counts.failed === 0"
          :label="t('page.tournaments.replayAnalysis.queue')"
          @click="queue(false)"
        />
        <SButton
          variant="tertiary"
          size="sm"
          icon="i-fluent-arrow-clockwise-24-regular"
          :loading="queueing === 'reanalyse'"
          :disabled="queueing !== null || analysis.counts.done === 0"
          :label="t('page.tournaments.replayAnalysis.reanalyse')"
          @click="queue(true)"
        />
      </div>

      <div v-if="failures.length > 0" class="flex flex-col gap-2">
        <h3 class="text-sm font-medium">{{ t("page.tournaments.replayAnalysis.failures") }}</h3>
        <ul class="flex flex-col gap-2 text-sm">
          <li
            v-for="failure in failures"
            :key="failure.ballchasingId"
            class="flex flex-col gap-1 rounded-surface bg-muted px-3 py-2"
          >
            <SLink :to="replayUrl(failure.ballchasingId)" target="_blank" rel="noopener noreferrer">
              {{ t("page.tournaments.replayAnalysis.game", { number: failure.gameNumber }) }}
            </SLink>
            <span class="text-muted">{{ failure.error }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
