<script lang="ts" setup>
import type { StatsImportItem, TournamentMatchListItem } from "@sarpbc/types";
import { participantName } from "@sarpbc/utils";
import { useIntervalFn } from "@vueuse/core";

const POLL_MS = 3000;

const { tournamentId, eventId, matches } = defineProps<{
  tournamentId: string;
  eventId: string;
  matches: TournamentMatchListItem[];
}>();

const { t, locale } = useI18n();
const toast = useToast();
const reportError = useReportError();
const localePath = useLocalePath();

const dateFormatter = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }),
);

const formatDate = (value: Date | string | null) =>
  value ? dateFormatter.value.format(new Date(value)) : "—";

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

const latest = computed(() => sync.value?.imports[0] ?? null);

const stageMatchIds = computed(() => new Set(matches.map((match) => match.id)));

const stageItems = computed(() =>
  (latest.value?.items ?? []).filter(
    (item) => item.matchId === null || stageMatchIds.value.has(item.matchId),
  ),
);

const active = computed(
  () => latest.value?.status === "pending" || latest.value?.status === "running",
);

const {
  data: games,
  pending: gamesPending,
  error: gamesError,
  refresh: refreshGames,
} = await useLazyAsyncData(
  () => `admin-tournament-${tournamentId}-stats-games`,
  () => getTournamentStatsGames(tournamentId),
  { server: false, watch: [() => tournamentId, () => latest.value?.finishedAt] },
);

const attachTarget = ref<StatsImportItem | null>(null);
const linksVersion = ref(0);

const attachedGame = (item: StatsImportItem) =>
  games.value?.find((game) =>
    game.replays.some((replay) => replay.ballchasingId === item.replayId),
  );

const onGamesChanged = async () => {
  linksVersion.value += 1;
  await refreshGames();
};

const poll = useIntervalFn(() => refresh(), POLL_MS, { immediate: false });

watch(active, (isActive) => (isActive ? poll.resume() : poll.pause()), { immediate: true });

const attention = computed(() =>
  stageItems.value.filter((item) => item.status === "unmatched" || item.status === "failed"),
);

const labelOf = (match: TournamentMatchListItem) => {
  const [a, b] = match.participants ?? [];
  const teams = `${a ? participantName(a) : "TBD"} vs ${b ? participantName(b) : "TBD"}`;

  return match.beginAt ? `${teams} · ${formatDate(match.beginAt)}` : teams;
};

const matchLabel = (matchId: string | null) => {
  const match = matches.find((candidate) => candidate.id === matchId);

  return match ? labelOf(match) : null;
};

const ROW_CLASS =
  "flex flex-col gap-0.5 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4";

const replayUrl = (item: StatsImportItem) => `https://ballchasing.com/replay/${item.replayId}`;

const itemMeta = (item: StatsImportItem) => {
  const label = matchLabel(item.matchId);

  const target =
    label && item.status !== "unmatched"
      ? t("page.tournaments.statsImport.game", { match: label, number: item.gameNumber })
      : (label ?? "—");

  return `${formatDate(item.playedAt)} · ${target}`;
};

const itemReason = (item: StatsImportItem) =>
  item.status === "unmatched" || item.status === "failed"
    ? t(`page.tournaments.statsImport.${item.status}.${item.reason}`)
    : "";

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
  <section class="flex flex-col gap-3 border border-default p-4">
    <div class="flex flex-col gap-1">
      <h2 class="text-lg font-semibold">{{ t("page.tournaments.statsImport.title") }}</h2>
      <p class="text-sm text-muted">{{ t("page.tournaments.statsImport.hint") }}</p>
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

    <div v-else class="flex flex-wrap items-center gap-2 text-sm">
      <span :class="sync?.groupId ? 'text-default' : 'text-muted'">
        {{
          sync?.groupId
            ? t("page.tournaments.statsImport.groupLine", { group: sync.groupId })
            : t("page.tournaments.statsImport.noGroup")
        }}
      </span>
      <SLink :to="localePath(`/tournaments/events/${eventId}`)">
        {{ t("page.tournaments.statsImport.editGroup") }}
      </SLink>
      <SButton
        v-if="sync?.groupId"
        variant="secondary"
        size="sm"
        icon="i-fluent-arrow-download-24-regular"
        :loading="requesting"
        :disabled="active"
        :label="t('page.tournaments.statsSync.importNow')"
        @click="importNow"
      />
    </div>

    <p v-if="sync && !latest" class="text-sm text-muted">
      {{ t("page.tournaments.statsImport.empty") }}
    </p>

    <div v-else-if="latest" class="flex flex-col gap-3" aria-live="polite">
      <TournamentStatsImportSummary :stats-import="latest" :items="stageItems" />

      <div v-if="attention.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-medium">{{ t("page.tournaments.statsImport.attention") }}</h3>
        <ul class="divide-y divide-default border-y border-default">
          <li v-for="row in attention" :key="row.replayId" :class="ROW_CLASS">
            <div class="flex min-w-0 flex-col">
              <SLink
                :to="replayUrl(row)"
                target="_blank"
                rel="noopener noreferrer"
                class="truncate text-highlighted"
              >
                {{ row.title }}
              </SLink>
              <span class="text-muted">{{ itemMeta(row) }}</span>
            </div>
            <div class="flex shrink-0 flex-col gap-1 sm:items-end">
              <span :class="row.status === 'failed' ? 'text-error' : 'text-muted'">
                {{ itemReason(row) }}
              </span>
              <span v-if="attachedGame(row)" class="text-success">
                {{
                  t("page.tournaments.statsAttach.attached", {
                    number: attachedGame(row)?.number,
                    match: matchLabel(attachedGame(row)?.matchId ?? null) ?? "—",
                  })
                }}
              </span>
              <SButton
                v-else
                variant="secondary"
                size="sm"
                icon="i-fluent-link-24-regular"
                :label="t('page.tournaments.statsAttach.action')"
                :aria-label="t('page.tournaments.statsAttach.actionFor', { title: row.title })"
                :disabled="!games"
                @click="attachTarget = row"
              />
            </div>
          </li>
        </ul>
      </div>
    </div>

    <TournamentStatsGames
      :tournament-id="tournamentId"
      :matches="matches"
      :games="games ?? undefined"
      :pending="gamesPending"
      :failed="!!gamesError"
      :match-label="labelOf"
      @retry="refreshGames()"
      @removed="onGamesChanged"
      @added="onGamesChanged"
    />

    <TournamentStatsPlayerLinks
      :tournament-id="tournamentId"
      :refresh-key="`${latest?.finishedAt ?? ''}:${linksVersion}`"
    />

    <TournamentStatsAttachReplay
      v-model:target="attachTarget"
      :tournament-id="tournamentId"
      :matches="matches"
      :games="games ?? []"
      :match-label="labelOf"
      @attached="onGamesChanged"
    />
  </section>
</template>
