<script lang="ts" setup>
import type {
  CompetitionDeletionSummary,
  TournamentDetail,
  TournamentDetailMatch,
  TournamentMatchListItem,
} from "@sarpbc/types";
import { getApiErrorMessage, participantName } from "@sarpbc/utils";

type Dialog =
  | { kind: "vods" | "forfeit" | "lineups" | "streamScore"; match: TournamentMatchListItem }
  | { kind: "bracket"; match: TournamentDetailMatch; label: string }
  | { kind: "matchForm"; match: TournamentDetailMatch | null }
  | { kind: "streams" | "viewership"; path: string; title: string }
  | {
      kind: "source";
      key: string;
      name: string;
      sourceUrl: string | null;
      save: (sourceUrl: string | null) => Promise<void>;
    }
  | { kind: "emptyBracket" };

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const tournamentId = computed(() => String(route.params.id));
const settingWinnerMatchId = ref<string | null>(null);
const dialog = ref<Dialog | null>(null);
const dialogOpen = ref(false);
const matchToDelete = ref<TournamentMatchListItem | null>(null);
const stageToDelete = ref<{ kind: "tournament"; id: string } | null>(null);
const awardsPanel = ref<{ refreshAwards: () => Promise<void> } | null>(null);
const { syncingId, failedFor, iconFor, run: runTournamentSync } = useTournamentSyncFeedback();

const {
  data: tournament,
  error: tournamentError,
  refresh: refreshTournament,
} = await useLazyAsyncData(
  () => `admin-tournament-${tournamentId.value}`,
  () => getTournamentById(tournamentId.value),
  { server: false, watch: [tournamentId] },
);

const {
  data: matches,
  error: matchesError,
  refresh: refreshMatches,
} = await useLazyAsyncData(
  () => `admin-tournament-${tournamentId.value}-matches`,
  () => getTournamentMatches(tournamentId.value),
  { server: false, watch: [tournamentId] },
);

const loadError = computed(() => tournamentError.value ?? matchesError.value);

const leaveDeletedStage = async ({ events }: CompetitionDeletionSummary) => {
  const eventId = tournament.value?.event.id;
  await navigateTo(
    localePath(eventId && events === 0 ? `/tournaments/events/${eventId}` : "/tournaments"),
  );
};

const reload = async () => {
  await Promise.all([refreshTournament(), refreshMatches()]);
};

const breadcrumbItems = computed(() => [
  { label: t("page.tournaments.title"), to: localePath("/tournaments") },
  { label: tournament.value?.name ?? tournamentId.value },
]);

const displayMatches = computed(() => matches.value ?? []);

const detailMatches = computed(
  () => new Map((tournament.value?.matches ?? []).map((match) => [match.id, match])),
);

const canGenerateBracket = computed(
  () =>
    !!tournament.value &&
    tournament.value.source !== "pandascore" &&
    tournament.value.hasBracket &&
    matches.value?.length === 0,
);

const openDialog = (next: Dialog) => {
  dialog.value = next;
  dialogOpen.value = true;
};

const matchLabel = (match: TournamentMatchListItem) => {
  const [teamA, teamB] = match.participants;
  const sides = `${teamA ? participantName(teamA) : "TBD"} vs ${teamB ? participantName(teamB) : "TBD"}`;
  const name = detailMatches.value.get(match.id)?.name;

  return name ? `${name} · ${sides}` : sides;
};

const matchSourceUrl = (match: TournamentMatchListItem) =>
  detailMatches.value.get(match.id)?.sourceUrl ?? null;

const openStageSource = (stage: TournamentDetail) => {
  openDialog({
    key: stage.id,
    kind: "source",
    name: stage.name,
    save: (sourceUrl) => setTournamentSource(stage.id, sourceUrl),
    sourceUrl: stage.sourceUrl,
  });
};

const openStreams = (path: string, name: string) => {
  openDialog({ kind: "streams", path, title: t("page.tournaments.streams.title", { name }) });
};

const openViewership = (path: string, name: string) => {
  openDialog({ kind: "viewership", path, title: t("page.tournaments.viewership.title", { name }) });
};

const matchActions = (match: TournamentMatchListItem) => {
  const detailed = detailMatches.value.get(match.id);
  const label = matchLabel(match);
  const synced = tournament.value?.source === "pandascore";

  return [
    ...(detailed
      ? [
          {
            icon: "i-fluent-edit-24-regular",
            label: t("page.tournaments.matchForm.editAction"),
            run: () => openDialog({ kind: "matchForm", match: detailed }),
          },
        ]
      : []),
    {
      icon: "i-fluent-video-clip-24-regular",
      label: t("page.tournaments.vods.action"),
      run: () => openDialog({ kind: "vods", match }),
    },
    {
      icon: "i-fluent-link-24-regular",
      label: t("source.action"),
      run: () =>
        openDialog({
          key: match.id,
          kind: "source",
          name: label,
          save: (sourceUrl) => setMatchSource(match.id, sourceUrl),
          sourceUrl: matchSourceUrl(match),
        }),
    },
    {
      icon: "i-fluent-flag-24-regular",
      label: t("page.tournaments.matchForfeit.action"),
      run: () => openDialog({ kind: "forfeit", match }),
    },
    {
      icon: "i-fluent-live-24-regular",
      label: t("page.tournaments.streams.matchAction"),
      run: () => openStreams(`/tournaments/matches/${match.id}/streams`, label),
    },
    {
      icon: "i-fluent-people-team-24-regular",
      label: t("page.tournaments.lineups.action"),
      run: () => openDialog({ kind: "lineups", match }),
    },
    {
      icon: "i-fluent-people-audience-24-regular",
      label: t("page.tournaments.viewership.matchAction"),
      run: () => openViewership(`/tournaments/matches/${match.id}/viewership`, label),
    },
    ...(synced || tournament.value?.source === "manual"
      ? [
          {
            icon: "i-fluent-scan-text-24-regular",
            label: t("page.tournaments.streamScore.action"),
            run: () => openDialog({ kind: "streamScore", match }),
          },
        ]
      : []),
    {
      icon: "i-fluent-organization-horizontal-24-regular",
      label: t("page.tournaments.bracket.action"),
      run: () => {
        if (detailed) {
          openDialog({ kind: "bracket", label, match: detailed });
        }
      },
    },
  ];
};

const matchScore = (match: TournamentMatchListItem) =>
  match.participants.length === 0
    ? "-"
    : match.participants
        .map((participant) => {
          const result = match.results.find((r) => r.participant === participant.id);
          const score = `${participantName(participant)}: ${result?.score ?? "-"}`;

          return participant.id === match.forfeitedBy
            ? `${score} (${t("page.tournaments.matchForfeit.forfeit")})`
            : score;
        })
        .join(" · ");

const handleRefresh = async () => {
  await runTournamentSync(tournamentId.value, async () => {
    await Promise.all([reload(), awardsPanel.value?.refreshAwards()]);
  });
};

const handleSetWinner = async (match: TournamentMatchListItem, participantId: string) => {
  settingWinnerMatchId.value = match.id;

  try {
    await setMatchWinner(match.id, participantId);
    toast.add({ color: "success", title: t("page.tournaments.match.setWinner") });
    await refreshMatches();
  } catch (winnerError) {
    reportError(winnerError);
  } finally {
    settingWinnerMatchId.value = null;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <template #action>
      <div class="flex flex-row gap-2">
        <template v-if="tournament">
          <SButton
            variant="secondary"
            icon="i-fluent-edit-24-regular"
            :label="$t('page.tournaments.edit.action')"
            :to="localePath(`/tournaments/${tournamentId}/edit`)"
          />
          <SButton
            variant="secondary"
            icon="i-fluent-link-24-regular"
            :label="$t('source.action')"
            @click="openStageSource(tournament)"
          />
          <SButton
            variant="secondary"
            icon="i-fluent-live-24-regular"
            :label="$t('page.tournaments.streams.tournamentAction')"
            @click="openStreams(`/tournaments/${tournamentId}/streams`, tournament.name)"
          />
          <SButton
            variant="secondary"
            icon="i-fluent-live-24-regular"
            :label="$t('page.tournaments.streams.eventAction')"
            @click="openStreams(`/events/${tournament.event.id}/streams`, tournament.event.name)"
          />
          <SButton
            variant="secondary"
            icon="i-fluent-people-audience-24-regular"
            :label="$t('page.tournaments.viewership.eventAction')"
            @click="
              openViewership(`/events/${tournament.event.id}/viewership`, tournament.event.name)
            "
          />
          <SButton
            variant="secondary"
            icon="i-fluent-add-24-regular"
            :label="$t('page.tournaments.matchForm.createAction')"
            @click="openDialog({ kind: 'matchForm', match: null })"
          />
        </template>
        <SButton
          v-if="canGenerateBracket"
          variant="secondary"
          icon="i-fluent-organization-horizontal-24-regular"
          :label="$t('page.tournaments.emptyBracket.action')"
          @click="openDialog({ kind: 'emptyBracket' })"
        />
        <SButton
          v-if="tournament?.source === 'pandascore'"
          :loading="syncingId === tournamentId"
          :icon="iconFor(tournamentId)"
          :danger="failedFor(tournamentId)"
          :label="$t('page.tournaments.match.syncScores')"
          @click="handleRefresh"
        />
        <SButton
          v-if="tournament"
          icon="i-fluent-delete-24-regular"
          variant="secondary"
          danger
          :label="$t('page.tournaments.deletion.title.tournament')"
          @click="stageToDelete = { id: tournament.id, kind: 'tournament' }"
        />
      </div>
    </template>

    <DashboardContent>
      <SErrorState
        v-if="loadError"
        :message="getApiErrorMessage(loadError) ?? $t('common.loadFailed')"
        @retry="reload()"
      />
      <div v-else class="flex flex-col gap-4">
        <template v-if="tournament">
          <div class="flex flex-col gap-1">
            <h1 class="text-2xl font-semibold">{{ tournament.name }}</h1>
            <p v-if="tournament.beginAt" class="text-sm text-muted">
              {{ new Date(tournament.beginAt).toLocaleDateString() }}
            </p>
            <SourceLink :url="tournament.sourceUrl" />
          </div>

          <TournamentAwardsPanel
            ref="awardsPanel"
            :tournament-id="tournamentId"
            :participants="tournament.participants"
          />

          <TournamentPrizesPanel
            :tournament-id="tournamentId"
            :prizepool="tournament.prizepool"
            :participants="tournament.participants"
          />

          <TournamentRosterSources
            v-if="tournament.source === 'manual'"
            :tournament-id="tournamentId"
            :participants="tournament.participants"
            @saved="refreshTournament()"
          />

          <TournamentStatsImportPanel :tournament-id="tournamentId" :matches="displayMatches" />
        </template>

        <p class="text-sm text-muted">
          {{ $t("page.tournaments.matchesCount", { count: displayMatches.length }) }}
        </p>

        <div
          v-if="displayMatches.length > 0"
          class="divide-y divide-default border-y border-default"
        >
          <div
            v-for="match in displayMatches"
            :key="match.id"
            class="flex w-full flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="flex min-w-0 flex-col gap-0.5">
              <p class="truncate text-sm font-medium text-highlighted">{{ matchLabel(match) }}</p>
              <p class="text-sm text-muted">
                {{ $t("page.tournaments.match.status") }}:
                {{ match.status ?? "unknown" }}
                · {{ $t("page.tournaments.match.score") }}: {{ matchScore(match) }}
              </p>
              <SourceLink :url="matchSourceUrl(match)" />
            </div>

            <div class="flex shrink-0 flex-row flex-wrap gap-1">
              <SButton
                v-for="action in matchActions(match)"
                :key="action.icon + action.label"
                variant="secondary"
                size="sm"
                :icon="action.icon"
                :label="action.label"
                @click="action.run"
              />
              <SButton
                v-for="participant in match.participants"
                :key="participant.id"
                variant="tertiary"
                size="sm"
                :loading="settingWinnerMatchId === match.id"
                :label="`${$t('page.tournaments.match.setWinner')}: ${participantName(participant)}`"
                @click="handleSetWinner(match, participant.id)"
              />
              <SButton
                variant="tertiary"
                danger
                size="sm"
                icon="i-fluent-delete-24-regular"
                :label="$t('page.tournaments.match.delete.action')"
                @click="matchToDelete = match"
              />
            </div>
          </div>
        </div>

        <div v-else-if="matches" class="py-8 text-center text-sm text-muted">
          {{ $t("page.tournaments.noMatches") }}
        </div>
      </div>
    </DashboardContent>

    <ConfirmDeleteModal
      v-model:target="matchToDelete"
      :title="$t('page.tournaments.match.delete.title')"
      :confirm-label="$t('page.tournaments.match.delete.action')"
      :message="
        (target) =>
          $t('page.tournaments.match.delete.confirm', {
            match: matchLabel(target),
            score: matchScore(target),
          })
      "
      :remove="(target) => deleteMatch(target.id)"
      @deleted="reload()"
    />

    <TournamentDeletionModal v-model:target="stageToDelete" @deleted="leaveDeletedStage" />

    <TournamentMatchVods
      v-if="dialog?.kind === 'vods'"
      v-model:open="dialogOpen"
      :match="dialog.match"
      :label="matchLabel(dialog.match)"
    />

    <SourceDialog
      v-if="dialog?.kind === 'source'"
      :key="dialog.key"
      v-model:open="dialogOpen"
      :name="dialog.name"
      :source-url="dialog.sourceUrl"
      :save="dialog.save"
      @saved="refreshTournament()"
    />

    <TournamentMatchForfeit
      v-if="dialog?.kind === 'forfeit'"
      :key="dialog.match.id"
      v-model:open="dialogOpen"
      :match="dialog.match"
      :label="matchLabel(dialog.match)"
      @saved="reload()"
    />

    <TournamentMatchLineups
      v-if="dialog?.kind === 'lineups' && tournament"
      :key="dialog.match.id"
      v-model:open="dialogOpen"
      :match="dialog.match"
      :label="matchLabel(dialog.match)"
      :participants="tournament.participants"
    />

    <TournamentMatchStreamScore
      v-if="dialog?.kind === 'streamScore'"
      :key="dialog.match.id"
      v-model:open="dialogOpen"
      :match="dialog.match"
      :label="matchLabel(dialog.match)"
      :synced="tournament?.source === 'pandascore'"
      :source-url="matchSourceUrl(dialog.match)"
      @confirmed="reload()"
    />

    <TournamentMatchBracket
      v-if="dialog?.kind === 'bracket' && tournament"
      :key="dialog.match.id"
      v-model:open="dialogOpen"
      :match="dialog.match"
      :label="dialog.label"
      :participants="tournament.participants"
      :stage-matches="tournament.matches"
      :synced="tournament.source === 'pandascore'"
      @saved="reload()"
    />

    <TournamentMatchForm
      v-if="dialog?.kind === 'matchForm' && tournament"
      :key="dialog.match?.id ?? 'new'"
      v-model:open="dialogOpen"
      :tournament-id="tournamentId"
      :participants="tournament.participants"
      :match="dialog.match"
      :synced="tournament.source === 'pandascore'"
      @saved="reload()"
    />

    <TournamentEmptyBracket
      v-if="dialog?.kind === 'emptyBracket'"
      v-model:open="dialogOpen"
      :tournament-id="tournamentId"
      @created="reload()"
    />

    <StreamEditor
      v-if="dialog?.kind === 'streams'"
      :key="dialog.path"
      v-model:open="dialogOpen"
      :path="dialog.path"
      :title="dialog.title"
    />

    <ViewershipEditor
      v-if="dialog?.kind === 'viewership'"
      :key="dialog.path"
      v-model:open="dialogOpen"
      :path="dialog.path"
      :title="dialog.title"
    />
  </NuxtLayout>
</template>
