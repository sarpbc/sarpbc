<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { UserListItem } from "@sarpbc/types";
import { ASSIGNABLE_ROLES } from "~/types/user";
import type { AssignableRole } from "~/types/user";

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();
const currentUser = useUser();

const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const roleItems = computed(() =>
  ASSIGNABLE_ROLES.map((role) => ({ label: t(`page.users.roles.${role}`), value: role })),
);

const columns: TableColumn<UserListItem>[] = [
  { accessorKey: "userName", header: t("page.users.columns.userName") },
  { accessorKey: "email", header: t("page.users.columns.email") },
  { header: t("page.users.columns.role"), id: "role" },
  {
    accessorKey: "createdAt",
    cell: ({ row }) => dateFormatter.value.format(new Date(row.original.createdAt)),
    header: t("page.users.columns.createdAt"),
  },
];

const savingId = ref<string | null>(null);
const pendingChange = ref<{ user: UserListItem; role: AssignableRole } | null>(null);
const isConfirmOpen = ref(false);

const list = reactive(useAdminList("admin-users", getUsers));

const roleOf = (user: UserListItem) => user.role ?? "member";

const applyRoleChange = async (user: UserListItem, role: AssignableRole) => {
  savingId.value = user.id;

  try {
    await changeUserRole(user.id, role);
    toast.add({
      color: "success",
      title: t("page.users.messages.updated", {
        role: t(`page.users.roles.${role}`),
        user: user.userName,
      }),
    });
  } catch (changeError) {
    reportError(changeError, t("page.users.messages.updateError"));
  } finally {
    savingId.value = null;
    await list.refresh();
  }
};

const requestRoleChange = (user: UserListItem, role: AssignableRole) => {
  if (role === roleOf(user)) {
    return;
  }

  if (role === "admin" || user.role === "admin") {
    pendingChange.value = { role, user };
    isConfirmOpen.value = true;

    return;
  }

  void applyRoleChange(user, role);
};

const confirmChange = async () => {
  const change = pendingChange.value;

  if (!change) {
    return;
  }

  isConfirmOpen.value = false;
  pendingChange.value = null;
  await applyRoleChange(change.user, change.role);
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t('page.users.title') }]" />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-4">
        <SInput
          v-model="list.searchInput"
          icon="i-lucide-search"
          class="w-full max-w-sm"
          :placeholder="$t('page.users.searchPlaceholder')"
          :aria-label="$t('page.users.searchPlaceholder')"
        />

        <DashboardPagedTable
          :list="list"
          :columns="columns"
          :count="$t('page.users.usersCount', { count: list.total }, list.total)"
          :load-error="$t('page.users.loadError')"
        >
          <template #empty>
            {{ list.search ? $t("page.users.emptySearch") : $t("page.users.empty") }}
          </template>
          <template #userName-cell="{ row }">
            <span translate="no">{{ row.original.userName }}</span>
          </template>
          <template #email-cell="{ row }">
            <span translate="no">{{ row.original.email }}</span>
          </template>
          <template #role-cell="{ row }">
            <SSelect
              :model-value="roleOf(row.original)"
              :items="roleItems"
              class="w-40"
              :aria-label="$t('page.users.columns.role')"
              :disabled="row.original.id === currentUser?.id || savingId === row.original.id"
              :loading="savingId === row.original.id"
              @update:model-value="requestRoleChange(row.original, $event)"
            />
          </template>
        </DashboardPagedTable>
      </div>
    </DashboardContent>

    <SModal
      v-model:open="isConfirmOpen"
      :title="$t('page.users.confirm.title')"
      :description="
        pendingChange
          ? $t('page.users.confirm.description', {
              user: pendingChange.user.userName,
              from: $t(`page.users.roles.${roleOf(pendingChange.user)}`),
              to: $t(`page.users.roles.${pendingChange.role}`),
            })
          : ''
      "
    >
      <template #footer>
        <SButton
          variant="tertiary"
          :label="$t('page.users.confirm.cancel')"
          @click="isConfirmOpen = false"
        />
        <SButton danger :label="$t('page.users.confirm.confirm')" @click="confirmChange" />
      </template>
    </SModal>
  </NuxtLayout>
</template>
