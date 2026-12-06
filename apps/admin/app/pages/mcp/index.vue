<script lang="ts" setup>
import { getApiErrorMessage } from "@sarpbc/utils";
import type { TableColumn } from "@sarpbc/design";
import type { McpConnection } from "@sarpbc/types";

const { t } = useI18n();
const toast = useToast();
const config = useRuntimeConfig();

const MCP_URL = `${config.public.apiBase}/mcp`;

const breadcrumbItems = [{ label: t("page.mcp.title") }];

const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const columns: TableColumn<McpConnection>[] = [
  {
    accessorKey: "name",
    cell: ({ row }) => row.original.name ?? t("page.mcp.unnamedClient"),
    header: t("page.mcp.columns.name"),
  },
  {
    accessorKey: "connectedAt",
    cell: ({ row }) => dateFormatter.value.format(new Date(row.original.connectedAt)),
    header: t("page.mcp.columns.connectedAt"),
  },
  { header: "", id: "actions" },
];

const copied = ref(false);
const connectionToRemove = ref<McpConnection | null>(null);

const {
  status,
  data: connections,
  refresh,
  error,
} = await useLazyAsyncData("admin-mcp-connections", () => getMcpConnections(), {
  default: () => [],
  server: false,
});

const copyUrl = async () => {
  try {
    await navigator.clipboard.writeText(MCP_URL);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    toast.add({ color: "danger", title: t("page.mcp.copyFailed") });
  }
};

const disconnect = async (connection: McpConnection) => {
  await disconnectMcpClient(connection.clientId);
  toast.add({ color: "success", title: t("page.mcp.disconnect.success") });
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-6">
        <section class="flex flex-col gap-3 rounded-lg border border-default p-6">
          <h2 class="text-lg font-semibold">{{ $t("page.mcp.server.title") }}</h2>
          <p class="text-sm text-muted">{{ $t("page.mcp.server.description") }}</p>
          <div class="flex flex-row gap-2">
            <SScrollArea
              orientation="horizontal"
              class="min-w-0 flex-1 rounded border border-default bg-muted"
            >
              <code class="block px-3 py-2 font-mono text-sm">{{ MCP_URL }}</code>
            </SScrollArea>
            <SButton
              :icon="copied ? 'i-lucide-copy-check' : 'i-lucide-copy'"
              :label="copied ? $t('page.mcp.server.copied') : $t('page.mcp.server.copy')"
              variant="secondary"
              class="shrink-0"
              @click="copyUrl"
            />
          </div>
        </section>

        <p v-if="status === 'pending'" class="text-sm text-muted">
          {{ $t("page.mcp.loading") }}
        </p>

        <SErrorState
          v-else-if="status === 'error'"
          :message="getApiErrorMessage(error) ?? $t('page.mcp.loadError')"
          @retry="refresh()"
        />

        <SEmptyState
          v-else-if="connections.length === 0"
          icon="i-fluent-plug-disconnected-24-regular"
          :title="$t('page.mcp.empty.title')"
          :hint="$t('page.mcp.empty.description')"
        />

        <ClientOnly v-else>
          <STable :data="connections" :columns="columns" sticky>
            <template #actions-cell="{ row }">
              <SButton
                variant="tertiary"
                danger
                size="sm"
                icon="i-fluent-plug-disconnected-24-regular"
                :aria-label="$t('page.mcp.disconnect.title')"
                @click="connectionToRemove = row.original"
              />
            </template>
          </STable>
        </ClientOnly>
      </div>
    </DashboardContent>

    <ConfirmDeleteModal
      v-model:target="connectionToRemove"
      :title="$t('page.mcp.disconnect.title')"
      :confirm-label="$t('page.mcp.disconnect.confirmButton')"
      :message="
        (target) =>
          $t('page.mcp.disconnect.confirm', { name: target.name ?? $t('page.mcp.unnamedClient') })
      "
      :remove="disconnect"
      icon="i-fluent-plug-disconnected-24-regular"
      :failed-title="$t('page.mcp.disconnect.failed')"
      @deleted="refresh()"
    />
  </NuxtLayout>
</template>
