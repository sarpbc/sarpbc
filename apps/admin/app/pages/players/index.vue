<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { Player } from "@sarpbc/types";

const { t } = useI18n();
const localePath = useLocalePath();
const reportError = useReportError();

const orDash = (value: string | null) => value || "-";

const columns: TableColumn<Player>[] = [
  { accessorKey: "name", header: t("page.players.columns.name") },
  ...(["firstName", "lastName", "nationality"] as const).map((key) => ({
    accessorKey: key,
    cell: ({ row }: { row: { original: Player } }) => orDash(row.original[key]),
    header: t(`page.players.columns.${key}`),
  })),
  { header: "", id: "actions" },
];

const list = reactive(useAdminList("admin-players", getAllPlayers));

const emptyPlayer = () => ({
  birthday: "",
  firstName: "",
  imageUrl: "",
  lastName: "",
  name: "",
  nationality: "",
});

const playerToDelete = ref<Player | null>(null);
const isCreateModalOpen = ref(false);
const isCreating = ref(false);
const newPlayer = ref(emptyPlayer());

const openCreateModal = () => {
  newPlayer.value = emptyPlayer();
  isCreateModalOpen.value = true;
};

const confirmCreate = async () => {
  if (!newPlayer.value.name) {
    return;
  }

  isCreating.value = true;

  try {
    const created = await createPlayer({
      ...withoutBlank(newPlayer.value),
      name: newPlayer.value.name,
    });

    isCreateModalOpen.value = false;
    await navigateTo(localePath(`/players/${created.id}`));
  } catch (createError) {
    reportError(createError);
  } finally {
    isCreating.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t('page.players.title') }]" />
    </template>
    <template #action>
      <SButton
        icon="i-fluent-add-24-regular"
        :label="$t('page.players.create.title')"
        @click="openCreateModal"
      />
    </template>

    <DashboardContent>
      <DashboardPagedTable
        :list="list"
        :columns="columns"
        :count="t('page.players.playersCount', { count: list.total })"
        :to="(player) => `/players/${player.id}`"
      >
        <template #empty>{{ $t("page.players.empty") }}</template>
        <template #actions-cell="{ row }">
          <SButton
            icon="i-fluent-delete-24-regular"
            variant="tertiary"
            danger
            size="sm"
            :aria-label="$t('page.players.delete.title')"
            @click="playerToDelete = row.original"
          />
        </template>
      </DashboardPagedTable>
    </DashboardContent>

    <SModal
      v-model:open="isCreateModalOpen"
      :title="$t('page.players.create.title')"
      :dismissible="!isCreating"
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <PlayerFields v-model="newPlayer" autofocus />
        </div>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.players.create.save')"
          :loading="isCreating"
          :disabled="!newPlayer.name"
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
      v-model:target="playerToDelete"
      :title="$t('page.players.delete.title')"
      :confirm-label="$t('page.players.delete.confirm_button')"
      :message="(player) => $t('page.players.delete.confirm', { name: player.name })"
      :remove="(player) => deletePlayer(player.id)"
      @deleted="list.refresh"
    />
  </NuxtLayout>
</template>
