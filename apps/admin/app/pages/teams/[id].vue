<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { ContractRole, Team, TeamContract } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const reportError = useReportError();
const teamId = String(route.params.id);

const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const formatDate = (dateStr: string | null) =>
  dateStr ? dateFormatter.value.format(new Date(dateStr)) : "-";

const isSavingTeam = ref(false);
const sourceOpen = ref(false);
const correctionSource = ref("");
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const teamForm = ref({
  imageUrl: "",
  location: "",
  name: "",
  national: false,
});

const {
  data: team,
  status,
  error,
  refresh,
} = await useLazyAsyncData(`admin-team-${teamId}`, () => getTeamById(teamId), {
  server: false,
});

const breadcrumbItems = computed(() => [
  {
    label: t("page.teams.title"),
    to: localePath("/teams"),
  },
  {
    label: team.value?.name ?? teamId,
  },
]);

watch(
  team,
  (p) => {
    if (p) {
      teamForm.value = {
        imageUrl: p.imageUrl ?? "",
        location: p.location ?? "",
        name: p.name ?? "",
        national: p.national,
      };
    }
  },
  { immediate: true },
);

const saveSource = async (sourceUrl: string | null) => {
  team.value = await updateTeam(teamId, { sourceUrl });
};

const saveTeam = async () => {
  if (!teamForm.value.name || sourceUrlError(correctionSource.value)) {
    return;
  }

  isSavingTeam.value = true;

  try {
    const body: UpdateTeamDto = {
      name: teamForm.value.name,
      national: teamForm.value.national,
      sourceUrl: normalizeSourceUrl(correctionSource.value) ?? undefined,
    };

    if (teamForm.value.location) {
      body.location = teamForm.value.location;
    }

    if (teamForm.value.imageUrl) {
      body.imageUrl = teamForm.value.imageUrl;
    }

    team.value = await updateTeam(teamId, body);
    correctionSource.value = "";
  } catch (saveError) {
    reportError(saveError);
  } finally {
    isSavingTeam.value = false;
  }
};

const teamToDelete = ref<Team | null>(null);

const isContractModalOpen = ref(false);
const contractToDelete = ref<TeamContract | null>(null);
const isSavingContract = ref(false);
const editingContract = ref<TeamContract | null>(null);

const contractRoleOptions = useContractRoleOptions();

const contractForm = ref<{
  playerId: string;
  role: ContractRole;
  startDate: string;
  endDate: string;
}>({
  endDate: "",
  playerId: "",
  role: "active",
  startDate: "",
});

const contractColumns: TableColumn<TeamContract>[] = [
  {
    accessorKey: "player",
    cell: ({ row }) => row.original.player.name,
    header: t("page.teams.contracts.columns.player"),
  },
  {
    accessorKey: "role",
    cell: ({ row }) => t(`common.contractRole.${row.original.role}`),
    header: t("page.teams.contracts.columns.role"),
  },
  {
    accessorKey: "startDate",
    cell: ({ row }) => formatDate(row.original.startDate),
    header: t("page.teams.contracts.columns.startDate"),
  },
  {
    accessorKey: "endDate",
    cell: ({ row }) => formatDate(row.original.endDate),
    header: t("page.teams.contracts.columns.endDate"),
  },
  { header: "", id: "actions" },
];

const {
  data: contracts,
  error: contractsError,
  refresh: refreshContracts,
} = await useLazyAsyncData(`admin-team-contracts-${teamId}`, () => getTeamContracts(teamId), {
  default: () => [],
  server: false,
});

const openCreateContractModal = () => {
  editingContract.value = null;
  contractForm.value = {
    endDate: "",
    playerId: "",
    role: "active",
    startDate: "",
  };
  isContractModalOpen.value = true;
};

const openEditContractModal = (contract: TeamContract) => {
  editingContract.value = contract;
  contractForm.value = {
    endDate: formatDateForInput(contract.endDate),
    playerId: contract.player.id,
    role: contract.role,
    startDate: formatDateForInput(contract.startDate),
  };
  isContractModalOpen.value = true;
};

const saveContract = async () => {
  if (!contractForm.value.playerId || !contractForm.value.startDate) {
    return;
  }

  isSavingContract.value = true;

  try {
    const body = {
      endDate: contractForm.value.endDate || null,
      playerId: contractForm.value.playerId,
      role: contractForm.value.role,
      startDate: contractForm.value.startDate,
    };

    await (editingContract.value
      ? updateTeamContract(teamId, editingContract.value.id, body)
      : createTeamContract(teamId, body));

    isContractModalOpen.value = false;
    await refreshContracts();
  } catch (saveError) {
    reportError(saveError);
  } finally {
    isSavingContract.value = false;
  }
};

const contractModalTitle = computed(() =>
  editingContract.value
    ? t("page.teams.contracts.edit.title")
    : t("page.teams.contracts.create.title"),
);
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <template #action>
      <div v-if="team" class="flex flex-row gap-2">
        <SButton
          v-if="team.source !== 'pandascore'"
          icon="i-fluent-delete-24-regular"
          variant="secondary"
          danger
          :label="$t('page.teams.delete.title')"
          @click="teamToDelete = team"
        />
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.teams.save')"
          :loading="isSavingTeam"
          :disabled="!teamForm.name || !!sourceUrlError(correctionSource)"
          @click="saveTeam"
        />
      </div>
    </template>

    <DashboardContent>
      <SErrorState
        v-if="status === 'error'"
        :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
        @retry="refresh()"
      />

      <div v-else class="flex flex-col gap-6">
        <div>
          <h2 class="mb-3 text-base font-semibold">
            {{ $t("page.teams.info.title") }}
          </h2>
          <div v-if="team" class="mb-4 flex flex-row items-center gap-2">
            <SourceLink :url="team.sourceUrl" class="min-w-0" />
            <SButton
              variant="secondary"
              size="sm"
              icon="i-fluent-link-24-regular"
              :label="$t('source.action')"
              @click="sourceOpen = true"
            />
          </div>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SFormField :label="$t('page.teams.fields.name')" required>
              <SInput v-model="teamForm.name" class="w-full" />
            </SFormField>
            <SFormField :label="$t('page.teams.fields.location')">
              <SInput v-model="teamForm.location" class="w-full" />
            </SFormField>
            <SFormField :label="$t('page.teams.fields.imageUrl')">
              <SInput v-model="teamForm.imageUrl" class="w-full" />
            </SFormField>
            <SSwitch
              v-model="teamForm.national"
              :label="$t('page.teams.fields.national')"
              :description="$t('page.teams.fields.nationalHint')"
            />
            <SourceCorrectionField
              v-if="team && team.pandascoreId !== null"
              v-model="correctionSource"
              :current="team.sourceUrl"
              :disabled="isSavingTeam"
              class="md:col-span-2"
            />
          </div>
        </div>

        <TeamAliases v-if="team" :team-id="teamId" :aliases="team.aliases" @changed="refresh()" />

        <div>
          <div class="mb-3 flex flex-row items-center justify-between">
            <h2 class="text-base font-semibold">
              {{ $t("page.teams.contracts.title") }}
            </h2>
            <SButton
              icon="i-fluent-add-24-regular"
              size="sm"
              :label="$t('page.teams.contracts.create.title')"
              @click="openCreateContractModal"
            />
          </div>

          <SErrorState
            v-if="contractsError"
            :message="getApiErrorMessage(contractsError) ?? $t('common.loadFailed')"
            @retry="refreshContracts()"
          />
          <STable v-else :data="contracts" :columns="contractColumns">
            <template #empty>
              {{ $t("page.teams.contracts.empty") }}
            </template>
            <template #actions-cell="{ row }">
              <div class="flex flex-row gap-1">
                <SButton
                  icon="i-fluent-edit-24-regular"
                  variant="tertiary"
                  size="sm"
                  @click="openEditContractModal(row.original)"
                />
                <SButton
                  icon="i-fluent-delete-24-regular"
                  variant="tertiary"
                  danger
                  size="sm"
                  @click="contractToDelete = row.original"
                />
              </div>
            </template>
          </STable>
        </div>
      </div>
    </DashboardContent>

    <SModal
      v-model:open="isContractModalOpen"
      :title="contractModalTitle"
      :dismissible="!isSavingContract"
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <SFormField :label="$t('page.teams.contracts.fields.playerId')" required>
            <SInput v-model="contractForm.playerId" class="w-full" />
          </SFormField>
          <SFormField :label="$t('page.teams.contracts.fields.role')" required>
            <SSelect v-model="contractForm.role" :items="contractRoleOptions" class="w-full" />
          </SFormField>
          <SFormField :label="$t('page.teams.contracts.fields.startDate')" required>
            <SInput v-model="contractForm.startDate" type="date" class="w-full" />
          </SFormField>
          <SFormField :label="$t('page.teams.contracts.fields.endDate')">
            <SInput v-model="contractForm.endDate" type="date" class="w-full" />
          </SFormField>
        </div>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.teams.contracts.save')"
          :loading="isSavingContract"
          :disabled="!contractForm.playerId || !contractForm.startDate"
          @click="saveContract"
        />
        <SButton
          variant="secondary"
          :label="$t('common.cancel')"
          :disabled="isSavingContract"
          @click="isContractModalOpen = false"
        />
      </template>
    </SModal>

    <ConfirmDeleteModal
      v-model:target="teamToDelete"
      :title="$t('page.teams.delete.title')"
      :confirm-label="$t('page.teams.delete.confirm_button')"
      :message="(target) => $t('page.teams.delete.confirm', { name: target.name })"
      :remove="(target) => deleteTeam(target.id)"
      @deleted="navigateTo(localePath('/teams'))"
    />

    <SourceDialog
      v-if="team"
      v-model:open="sourceOpen"
      :name="team.name"
      :source-url="team.sourceUrl"
      :save="saveSource"
    />

    <ConfirmDeleteModal
      v-model:target="contractToDelete"
      :title="$t('page.teams.contracts.delete.title')"
      :confirm-label="$t('page.teams.contracts.delete.confirm_button')"
      :message="
        (contract) => $t('page.teams.contracts.delete.confirm', { player: contract.player.name })
      "
      :remove="(contract) => deleteTeamContract(teamId, contract.id)"
      @deleted="refreshContracts"
    />
  </NuxtLayout>
</template>
