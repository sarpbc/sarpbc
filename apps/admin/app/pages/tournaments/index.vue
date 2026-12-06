<script lang="ts" setup>
import { tournamentStageLabel } from "@sarpbc/utils";
import type { TableColumn } from "@sarpbc/design";
import type { TournamentListItem } from "@sarpbc/types";

const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const isSyncingAdditions = ref(false);
const { syncingId, failedFor, iconFor, run: runTournamentSync } = useTournamentSyncFeedback();

const list = reactive(useAdminList("admin-tournaments-list", getAllTournaments));

const columns: TableColumn<TournamentListItem>[] = [
  {
    cell: ({ row }) => tournamentStageLabel(row.original),
    header: t("page.tournaments.columns.name"),
    id: "name",
  },
  { header: t("page.tournaments.columns.source"), id: "source" },
  {
    cell: ({ row }) =>
      row.original.beginAt ? new Date(row.original.beginAt).toLocaleDateString() : "-",
    header: t("page.tournaments.columns.beginAt"),
    id: "beginAt",
  },
  { header: t("page.tournaments.columns.actions"), id: "actions" },
];

const links = [
  ["events", "i-fluent-calendar-ltr-24-regular", "events.title"],
  ["leagues", "i-fluent-ribbon-24-regular", "leagues.title"],
  ["pandascore-exclusions", "i-fluent-prohibited-24-regular", "exclusions.title"],
] as const;

const isManualTournament = (tournament: TournamentListItem) => tournament.source !== "pandascore";

const handleSyncAdditions = async () => {
  isSyncingAdditions.value = true;

  try {
    await syncTournamentAdditions();
    toast.add({ color: "success", title: t("page.tournaments.syncAdditions") });
    await list.refresh();
  } catch (syncError) {
    reportError(syncError);
  } finally {
    isSyncingAdditions.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t('page.tournaments.title') }]" />
    </template>
    <template #action>
      <div class="flex flex-row flex-wrap gap-2">
        <SButton
          v-for="[path, icon, label] in links"
          :key="path"
          variant="tertiary"
          :icon="icon"
          :label="$t(`page.tournaments.${label}`)"
          :to="localePath(`/tournaments/${path}`)"
        />
        <SButton
          variant="secondary"
          icon="i-fluent-add-24-regular"
          :label="$t('page.tournaments.create.action')"
          :to="localePath('/tournaments/create')"
        />
        <SButton
          :loading="isSyncingAdditions"
          icon="i-fluent-arrow-sync-24-regular"
          :label="$t('page.tournaments.syncAdditions')"
          @click="handleSyncAdditions"
        />
      </div>
    </template>

    <DashboardContent>
      <DashboardPagedTable
        :list="list"
        :columns="columns"
        :count="t('page.tournaments.tournamentsCount', { count: list.total })"
        :to="(tournament) => `/tournaments/${tournament.id}`"
        always-count
      >
        <template #empty>{{ $t("page.tournaments.noTournaments") }}</template>
        <template #source-cell="{ row }">
          <SBadge
            :color="isManualTournament(row.original) ? 'info' : 'neutral'"
            :label="$t(`page.tournaments.source.${row.original.source}`)"
          />
        </template>
        <template #actions-cell="{ row }">
          <div class="flex flex-row items-center justify-end gap-1">
            <SButton
              variant="tertiary"
              size="sm"
              icon="i-fluent-edit-24-regular"
              :title="$t('page.tournaments.edit.action')"
              :to="localePath(`/tournaments/${row.original.id}/edit`)"
            />
            <SButton
              v-if="!isManualTournament(row.original)"
              variant="tertiary"
              size="sm"
              :icon="iconFor(row.original.id)"
              :danger="failedFor(row.original.id)"
              :loading="syncingId === row.original.id"
              :title="$t('page.tournaments.syncTournament')"
              @click="runTournamentSync(row.original.id, list.refresh)"
            />
          </div>
        </template>
      </DashboardPagedTable>
    </DashboardContent>
  </NuxtLayout>
</template>
