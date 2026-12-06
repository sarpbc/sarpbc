<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { ContractRole } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

interface ContractRow {
  id: string;
  role: ContractRole;
  startDate: string;
  endDate: string | null;
  other: { id: string; name: string };
}

interface ContractForm {
  otherId: string;
  role: ContractRole;
  startDate: string;
  endDate: string;
}

const { owner, ownerId } = defineProps<{ owner: "player" | "team"; ownerId: string }>();

const { t } = useI18n();
const reportError = useReportError();
const contractRoleOptions = useContractRoleOptions();
const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const other = owner === "player" ? "team" : "player";
const prefix = `page.${owner}s.contracts`;

const toRow = (contract: Omit<ContractRow, "other">, { id, name }: ContractRow["other"]) =>
  ({ ...contract, other: { id, name } }) satisfies ContractRow;

const fields = ({ endDate, role, startDate }: ContractForm) => ({
  endDate: endDate || null,
  role,
  startDate,
});

const api =
  owner === "player"
    ? {
        list: async () => {
          const contracts = await getPlayerContracts(ownerId);

          return contracts.map(({ team, ...contract }) => toRow(contract, team));
        },
        remove: async (id: string) => {
          await deletePlayerContract(ownerId, id);
        },
        save: async (id: string | null, form: ContractForm) => {
          const body = { ...fields(form), teamId: form.otherId };
          await (id
            ? updatePlayerContract(ownerId, id, body)
            : createPlayerContract(ownerId, body));
        },
      }
    : {
        list: async () => {
          const contracts = await getTeamContracts(ownerId);

          return contracts.map(({ player, ...contract }) => toRow(contract, player));
        },
        remove: async (id: string) => {
          await deleteTeamContract(ownerId, id);
        },
        save: async (id: string | null, form: ContractForm) => {
          const body = { ...fields(form), playerId: form.otherId };
          await (id ? updateTeamContract(ownerId, id, body) : createTeamContract(ownerId, body));
        },
      };

const formatDate = (date: string | null) =>
  date ? dateFormatter.value.format(new Date(date)) : "-";

const columns: TableColumn<ContractRow>[] = [
  {
    cell: ({ row }) => row.original.other.name,
    header: t(`${prefix}.columns.${other}`),
    id: other,
  },
  {
    accessorKey: "role",
    cell: ({ row }) => t(`common.contractRole.${row.original.role}`),
    header: t(`${prefix}.columns.role`),
  },
  {
    accessorKey: "startDate",
    cell: ({ row }) => formatDate(row.original.startDate),
    header: t(`${prefix}.columns.startDate`),
  },
  {
    accessorKey: "endDate",
    cell: ({ row }) => formatDate(row.original.endDate),
    header: t(`${prefix}.columns.endDate`),
  },
  { header: "", id: "actions" },
];

const {
  data: contracts,
  error,
  refresh,
} = await useLazyAsyncData(`admin-${owner}-contracts-${ownerId}`, api.list, {
  default: () => [],
  server: false,
});

const isModalOpen = ref(false);
const isSaving = ref(false);
const editing = ref<ContractRow | null>(null);
const toDelete = ref<ContractRow | null>(null);
const form = ref<ContractForm>({ endDate: "", otherId: "", role: "active", startDate: "" });

const openModal = (contract: ContractRow | null) => {
  editing.value = contract;
  form.value = {
    endDate: formatDateForInput(contract?.endDate),
    otherId: contract?.other.id ?? "",
    role: contract?.role ?? "active",
    startDate: formatDateForInput(contract?.startDate),
  };
  isModalOpen.value = true;
};

const save = async () => {
  if (!form.value.otherId || !form.value.startDate) {
    return;
  }

  isSaving.value = true;

  try {
    await api.save(editing.value?.id ?? null, form.value);
    isModalOpen.value = false;
    await refresh();
  } catch (saveError) {
    reportError(saveError);
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <div>
    <div class="mb-3 flex flex-row items-center justify-between">
      <h2 class="text-base font-semibold">{{ t(`${prefix}.title`) }}</h2>
      <SButton
        icon="i-fluent-add-24-regular"
        size="sm"
        :label="t(`${prefix}.create.title`)"
        @click="openModal(null)"
      />
    </div>

    <SErrorState
      v-if="error"
      :message="getApiErrorMessage(error) ?? t('common.loadFailed')"
      @retry="refresh()"
    />
    <STable v-else :data="contracts" :columns="columns">
      <template #empty>{{ t(`${prefix}.empty`) }}</template>
      <template #actions-cell="{ row }">
        <div class="flex flex-row gap-1">
          <SButton
            icon="i-fluent-edit-24-regular"
            variant="tertiary"
            size="sm"
            @click="openModal(row.original)"
          />
          <SButton
            icon="i-fluent-delete-24-regular"
            variant="tertiary"
            danger
            size="sm"
            @click="toDelete = row.original"
          />
        </div>
      </template>
    </STable>

    <SModal
      v-model:open="isModalOpen"
      :title="t(`${prefix}.${editing ? 'edit' : 'create'}.title`)"
      :dismissible="!isSaving"
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <SFormField :label="t(`${prefix}.fields.${other}Id`)" required>
            <SInput v-model="form.otherId" class="w-full" />
          </SFormField>
          <SFormField :label="t(`${prefix}.fields.role`)" required>
            <SSelect v-model="form.role" :items="contractRoleOptions" class="w-full" />
          </SFormField>
          <SFormField :label="t(`${prefix}.fields.startDate`)" required>
            <SInput v-model="form.startDate" type="date" class="w-full" />
          </SFormField>
          <SFormField :label="t(`${prefix}.fields.endDate`)">
            <SInput v-model="form.endDate" type="date" class="w-full" />
          </SFormField>
        </div>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-save-24-regular"
          :label="t(`${prefix}.save`)"
          :loading="isSaving"
          :disabled="!form.otherId || !form.startDate"
          @click="save"
        />
        <SButton
          variant="secondary"
          :label="t('common.cancel')"
          :disabled="isSaving"
          @click="isModalOpen = false"
        />
      </template>
    </SModal>

    <ConfirmDeleteModal
      v-model:target="toDelete"
      :title="t(`${prefix}.delete.title`)"
      :confirm-label="t(`${prefix}.delete.confirm_button`)"
      :message="(contract) => t(`${prefix}.delete.confirm`, { [other]: contract.other.name })"
      :remove="(contract) => api.remove(contract.id)"
      @deleted="refresh"
    />
  </div>
</template>
