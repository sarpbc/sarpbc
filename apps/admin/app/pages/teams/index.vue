<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { Team } from "@sarpbc/types";

const { t } = useI18n();
const localePath = useLocalePath();
const reportError = useReportError();

const columns: TableColumn<Team>[] = [
  { accessorKey: "name", header: t("page.teams.columns.name") },
  {
    accessorKey: "location",
    cell: ({ row }) => row.original.location || "-",
    header: t("page.teams.columns.location"),
  },
  { header: "", id: "actions" },
];

const list = reactive(useAdminList("admin-teams", getAllTeams));

const emptyTeam = () => ({ imageUrl: "", location: "", name: "" });

const teamToDelete = ref<Team | null>(null);
const isCreateModalOpen = ref(false);
const isCreating = ref(false);
const isSyncing = ref(false);
const newTeam = ref(emptyTeam());

const openCreateModal = () => {
  newTeam.value = emptyTeam();
  isCreateModalOpen.value = true;
};

const confirmCreate = async () => {
  if (!newTeam.value.name) {
    return;
  }

  isCreating.value = true;

  try {
    const created = await createTeam({ ...withoutBlank(newTeam.value), name: newTeam.value.name });

    isCreateModalOpen.value = false;
    await navigateTo(localePath(`/teams/${created.id}`));
  } catch (createError) {
    reportError(createError);
  } finally {
    isCreating.value = false;
  }
};

const onSyncTeams = async () => {
  isSyncing.value = true;

  try {
    await syncTeamFromPandascore();
    await list.refresh();
  } catch (syncError) {
    reportError(syncError);
  } finally {
    isSyncing.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t('page.teams.title') }]" />
    </template>
    <template #action>
      <div class="flex flex-row gap-2">
        <SButton
          icon="i-fluent-arrow-sync-24-regular"
          variant="secondary"
          :label="isSyncing ? $t('page.teams.syncingPandascore') : $t('page.teams.syncPandascore')"
          :loading="isSyncing"
          :disabled="isSyncing"
          @click="onSyncTeams"
        />
        <SButton
          icon="i-fluent-add-24-regular"
          :label="$t('page.teams.create.title')"
          @click="openCreateModal"
        />
      </div>
    </template>

    <DashboardContent>
      <DashboardPagedTable
        :list="list"
        :columns="columns"
        :count="t('page.teams.teamsCount', { count: list.total })"
        :to="(team) => `/teams/${team.id}`"
      >
        <template #empty>{{ $t("page.teams.empty") }}</template>
        <template #actions-cell="{ row }">
          <SButton
            v-if="row.original.source !== 'pandascore'"
            icon="i-fluent-delete-24-regular"
            variant="tertiary"
            danger
            size="sm"
            :aria-label="$t('page.teams.delete.title')"
            @click="teamToDelete = row.original"
          />
        </template>
      </DashboardPagedTable>
    </DashboardContent>

    <SModal
      v-model:open="isCreateModalOpen"
      :title="$t('page.teams.create.title')"
      :dismissible="!isCreating"
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <TeamFields v-model="newTeam" autofocus />
        </div>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.teams.create.save')"
          :loading="isCreating"
          :disabled="!newTeam.name"
          @click="confirmCreate"
        />
        <SButton
          variant="secondary"
          :label="$t('common.cancel')"
          :disabled="isCreating"
          @click="isCreateModalOpen = false"
        />
      </template>
    </SModal>

    <ConfirmDeleteModal
      v-model:target="teamToDelete"
      :title="$t('page.teams.delete.title')"
      :confirm-label="$t('page.teams.delete.confirm_button')"
      :message="(team) => $t('page.teams.delete.confirm', { name: team.name })"
      :remove="(team) => deleteTeam(team.id)"
      @deleted="list.refresh"
    />
  </NuxtLayout>
</template>
