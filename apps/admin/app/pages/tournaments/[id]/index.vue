<script lang="ts" setup>
import type {
  TournamentDetail,
  TournamentDetailMatch,
  TournamentMatchListItem,
} from "@sarpbc/types";
import { getApiErrorMessage, participantName } from "@sarpbc/utils";

interface SourceTarget {
  key: string;
  name: string;
  sourceUrl: string | null;
  save: (sourceUrl: string | null) => Promise<void>;
}

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const tournamentId = computed(() => String(route.params.id));
const settingWinnerMatchId = ref<string | null>(null);
const vodsMatch = ref<TournamentMatchListItem | null>(null);
const vodsOpen = ref(false);
const lineupsMatch = ref<TournamentMatchListItem | null>(null);
const lineupsOpen = ref(false);
const streamScoreMatch = ref<TournamentMatchListItem | null>(null);
const streamScoreOpen = ref(false);
const streamsTarget = ref<{ path: string; title: string } | null>(null);
const streamsOpen = ref(false);
const viewershipTarget = ref<{ path: string; title: string } | null>(null);
const viewershipOpen = ref(false);
const bracketMatch = ref<{ match: TournamentDetailMatch; label: string } | null>(null);
const bracketOpen = ref(false);
const sourceTarget = ref<SourceTarget | null>(null);
const sourceOpen = ref(false);
const forfeitMatch = ref<TournamentMatchListItem | null>(null);
const forfeitOpen = ref(false);
const emptyBracketOpen = ref(false);
const matchFormMatch = ref<TournamentDetailMatch | null>(null);
const matchFormOpen = ref(false);
const matchToDelete = ref<TournamentMatchListItem | null>(null);
const stageToDelete = ref<TournamentDetail | null>(null);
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

const leaveDeletedStage = async () => {
  const eventId = tournament.value?.event.id;
  await navigateTo(localePath(eventId ? `/tournaments/events/${eventId}` : "/tournaments"));
};

const reload = async () => {
  await Promise.all([refreshTournament(), refreshMatches()]);
};

const breadcrumbItems = computed(() => [
  {
    label: t("page.tournaments.title"),
    to: localePath("/tournaments"),
  },
  {
    label: tournament.value?.name ?? tournamentId.value,
  },
]);

const displayMatches = computed(() => matches.value ?? []);

const detailMatches = computed(
  () => new Map((tournament.value?.matches ?? []).map((match) => [match.id, match])),
);

const managesMatches = computed(
  () => !!tournament.value && tournament.value.source !== "pandascore",
);

const canGenerateBracket = computed(
  () =>
    managesMatches.value && tournament.value?.hasBracket === true && matches.value?.length === 0,
);

const matchLabel = (match: TournamentMatchListItem) => {
  const [teamA, teamB] = match.participants;
  const sides = `${teamA ? participantName(teamA) : "TBD"} vs ${teamB ? participantName(teamB) : "TBD"}`;
  const name = detailMatches.value.get(match.id)?.name;

  return name ? `${name} · ${sides}` : sides;
};

const openBracket = (match: TournamentMatchListItem) => {
  const detailed = detailMatches.value.get(match.id);

  if (!detailed) {
    return;
  }

  bracketMatch.value = { label: matchLabel(match), match: detailed };
  bracketOpen.value = true;
};

const matchSourceUrl = (match: TournamentMatchListItem) =>
  detailMatches.value.get(match.id)?.sourceUrl ?? null;

const openMatchForm = (match: TournamentMatchListItem | null) => {
  matchFormMatch.value = match ? (detailMatches.value.get(match.id) ?? null) : null;
  matchFormOpen.value = true;
};

const openMatchSource = (match: TournamentMatchListItem) => {
  sourceTarget.value = {
    key: match.id,
    name: matchLabel(match),
    save: (sourceUrl) => setMatchSource(match.id, sourceUrl),
    sourceUrl: matchSourceUrl(match),
  };
  sourceOpen.value = true;
};

const openStageSource = (stage: TournamentDetail) => {
  sourceTarget.value = {
    key: stage.id,
    name: stage.name,
    save: (sourceUrl) => setTournamentSource(stage.id, sourceUrl),
    sourceUrl: stage.sourceUrl,
  };
  sourceOpen.value = true;
};

const openForfeit = (match: TournamentMatchListItem) => {
  forfeitMatch.value = match;
  forfeitOpen.value = true;
};

const matchScore = (match: TournamentMatchListItem) => {
  if (!match.participants?.length) {
    return "-";
  }

  return match.participants
    .map((participant) => {
      const result = match.results?.find((r) => r.participant === participant.id);
      const score = `${participantName(participant)}: ${result?.score ?? "-"}`;

      return participant.id === match.forfeitedBy
        ? `${score} (${t("page.tournaments.matchForfeit.forfeit")})`
        : score;
    })
    .join(" · ");
};

const handleRefresh = async () => {
  try {
    await runTournamentSync(tournamentId.value, async () => {
      await Promise.all([
        refreshTournament(),
        refreshMatches(),
        awardsPanel.value?.refreshAwards() ?? Promise.resolve(),
      ]);
    });
  } catch (syncError) {
    reportError(syncError);
  }
};

const openVods = (match: TournamentMatchListItem) => {
  vodsMatch.value = match;
  vodsOpen.value = true;
};

const openStreamScore = (match: TournamentMatchListItem) => {
  streamScoreMatch.value = match;
  streamScoreOpen.value = true;
};

const openLineups = (match: TournamentMatchListItem) => {
  lineupsMatch.value = match;
  lineupsOpen.value = true;
};

const openStreams = (path: string, name: string) => {
  streamsTarget.value = { path, title: t("page.tournaments.streams.title", { name }) };
  streamsOpen.value = true;
};

const openViewership = (path: string, name: string) => {
  viewershipTarget.value = { path, title: t("page.tournaments.viewership.title", { name }) };
  viewershipOpen.value = true;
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
        <SButton
          v-if="tournament"
          variant="secondary"
          icon="i-fluent-edit-24-regular"
          :label="$t('page.tournaments.edit.action')"
          :to="localePath(`/tournaments/${tournamentId}/edit`)"
        />
        <SButton
          v-if="tournament"
          variant="secondary"
          icon="i-fluent-link-24-regular"
          :label="$t('source.action')"
          @click="openStageSource(tournament)"
        />
        <SButton
          v-if="tournament"
          variant="secondary"
          icon="i-fluent-live-24-regular"
          :label="$t('page.tournaments.streams.tournamentAction')"
          @click="openStreams(`/tournaments/${tournamentId}/streams`, tournament.name)"
        />
        <SButton
          v-if="tournament"
          variant="secondary"
          icon="i-fluent-live-24-regular"
          :label="$t('page.tournaments.streams.eventAction')"
          @click="openStreams(`/events/${tournament.event.id}/streams`, tournament.event.name)"
        />
        <SButton
          v-if="tournament"
          variant="secondary"
          icon="i-fluent-people-audience-24-regular"
          :label="$t('page.tournaments.viewership.eventAction')"
          @click="
            openViewership(`/events/${tournament.event.id}/viewership`, tournament.event.name)
          "
        />
        <SButton
          v-if="managesMatches"
          variant="secondary"
          icon="i-fluent-add-24-regular"
          :label="$t('page.tournaments.matchForm.createAction')"
          @click="openMatchForm(null)"
        />
        <SButton
          v-if="canGenerateBracket"
          variant="secondary"
          icon="i-fluent-organization-horizontal-24-regular"
          :label="$t('page.tournaments.emptyBracket.action')"
          @click="emptyBracketOpen = true"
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
          v-if="tournament?.source === 'manual' && matches?.length === 0"
          icon="i-fluent-delete-24-regular"
          variant="secondary"
          danger
          :label="$t('page.tournaments.delete.title')"
          @click="stageToDelete = tournament"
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
        <div v-if="tournament" class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold">{{ tournament.name }}</h1>
          <p v-if="tournament.beginAt" class="text-sm text-muted">
            {{ new Date(tournament.beginAt).toLocaleDateString() }}
          </p>
          <SourceLink :url="tournament.sourceUrl" />
        </div>

        <TournamentAwardsPanel
          v-if="tournament"
          ref="awardsPanel"
          :tournament-id="tournamentId"
          :participants="tournament.participants ?? []"
        />

        <TournamentPrizesPanel
          v-if="tournament"
          :tournament-id="tournamentId"
          :prizepool="tournament.prizepool"
          :participants="tournament.participants ?? []"
        />

        <TournamentRosterSources
          v-if="tournament?.source === 'manual'"
          :tournament-id="tournamentId"
          :participants="tournament.participants ?? []"
          @saved="refreshTournament()"
        />

        <TournamentStatsImportPanel
          v-if="tournament"
          :tournament-id="tournamentId"
          :matches="matches ?? []"
        />

        <p class="text-sm text-muted">
          {{
            $t("page.tournaments.matchesCount", {
              count: displayMatches.length,
            })
          }}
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
                v-if="detailMatches.has(match.id)"
                variant="secondary"
                size="sm"
                icon="i-fluent-edit-24-regular"
                :label="$t('page.tournaments.matchForm.editAction')"
                @click="openMatchForm(match)"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-video-clip-24-regular"
                :label="$t('page.tournaments.vods.action')"
                @click="openVods(match)"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-link-24-regular"
                :label="$t('source.action')"
                @click="openMatchSource(match)"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-flag-24-regular"
                :label="$t('page.tournaments.matchForfeit.action')"
                @click="openForfeit(match)"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-live-24-regular"
                :label="$t('page.tournaments.streams.matchAction')"
                @click="openStreams(`/tournaments/matches/${match.id}/streams`, matchLabel(match))"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-people-team-24-regular"
                :label="$t('page.tournaments.lineups.action')"
                @click="openLineups(match)"
              />
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-people-audience-24-regular"
                :label="$t('page.tournaments.viewership.matchAction')"
                @click="
                  openViewership(`/tournaments/matches/${match.id}/viewership`, matchLabel(match))
                "
              />
              <SButton
                v-if="tournament?.source === 'manual' || tournament?.source === 'pandascore'"
                variant="secondary"
                size="sm"
                icon="i-fluent-scan-text-24-regular"
                :label="$t('page.tournaments.streamScore.action')"
                @click="openStreamScore(match)"
              />
              <SButton
                v-if="managesMatches"
                variant="secondary"
                size="sm"
                icon="i-fluent-organization-horizontal-24-regular"
                :label="$t('page.tournaments.bracket.action')"
                @click="openBracket(match)"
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

    <ConfirmDeleteModal
      v-model:target="stageToDelete"
      :title="$t('page.tournaments.delete.title')"
      :confirm-label="$t('page.tournaments.delete.confirmButton')"
      :message="(target) => $t('page.tournaments.delete.confirm', { name: target.name })"
      :remove="(target) => deleteTournament(target.id)"
      @deleted="leaveDeletedStage()"
    />

    <TournamentMatchVods
      v-if="vodsMatch"
      v-model:open="vodsOpen"
      :match="vodsMatch"
      :label="matchLabel(vodsMatch)"
    />

    <SourceDialog
      v-if="sourceTarget"
      :key="sourceTarget.key"
      v-model:open="sourceOpen"
      :name="sourceTarget.name"
      :source-url="sourceTarget.sourceUrl"
      :save="sourceTarget.save"
      @saved="refreshTournament()"
    />

    <TournamentMatchForfeit
      v-if="forfeitMatch"
      :key="forfeitMatch.id"
      v-model:open="forfeitOpen"
      :match="forfeitMatch"
      :label="matchLabel(forfeitMatch)"
      @saved="reload()"
    />

    <TournamentMatchLineups
      v-if="lineupsMatch && tournament"
      :key="lineupsMatch.id"
      v-model:open="lineupsOpen"
      :match="lineupsMatch"
      :label="matchLabel(lineupsMatch)"
      :participants="tournament.participants ?? []"
    />

    <TournamentMatchStreamScore
      v-if="streamScoreMatch"
      :key="streamScoreMatch.id"
      v-model:open="streamScoreOpen"
      :match="streamScoreMatch"
      :label="matchLabel(streamScoreMatch)"
      :synced="tournament?.source === 'pandascore'"
      :source-url="matchSourceUrl(streamScoreMatch)"
      @confirmed="reload()"
    />

    <TournamentMatchBracket
      v-if="bracketMatch && tournament"
      :key="bracketMatch.match.id"
      v-model:open="bracketOpen"
      :match="bracketMatch.match"
      :label="bracketMatch.label"
      :participants="tournament.participants ?? []"
      :stage-matches="tournament.matches"
      @saved="reload()"
    />

    <TournamentMatchForm
      v-if="tournament"
      :key="matchFormMatch?.id ?? 'new'"
      v-model:open="matchFormOpen"
      :tournament-id="tournamentId"
      :participants="tournament.participants ?? []"
      :match="matchFormMatch"
      :synced="tournament.source === 'pandascore'"
      @saved="reload()"
    />

    <TournamentEmptyBracket
      v-if="canGenerateBracket"
      v-model:open="emptyBracketOpen"
      :tournament-id="tournamentId"
      @created="reload()"
    />

    <StreamEditor
      v-if="streamsTarget"
      :key="streamsTarget.path"
      v-model:open="streamsOpen"
      :path="streamsTarget.path"
      :title="streamsTarget.title"
    />

    <ViewershipEditor
      v-if="viewershipTarget"
      :key="viewershipTarget.path"
      v-model:open="viewershipOpen"
      :path="viewershipTarget.path"
      :title="viewershipTarget.title"
    />
  </NuxtLayout>
</template>
