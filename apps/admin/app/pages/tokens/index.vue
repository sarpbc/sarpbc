<script lang="ts" setup>
import { TOKEN_NAME_MAX_LENGTH, getApiErrorMessage } from "@sarpbc/utils";
import type { TableColumn } from "@sarpbc/design";
import type { PatToken } from "@sarpbc/types";

const { t } = useI18n();
const toast = useToast();
const config = useRuntimeConfig();

const MCP_URL = `${config.public.apiBase}/mcp`;

const breadcrumbItems = [
  {
    label: t("page.tokens.title"),
  },
];

const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const columns: TableColumn<PatToken>[] = [
  {
    accessorKey: "name",
    header: t("page.tokens.columns.name"),
  },
  {
    accessorKey: "createdAt",
    cell: ({ row }) => dateFormatter.value.format(new Date(row.original.createdAt)),
    header: t("page.tokens.columns.createdAt"),
  },
  {
    accessorKey: "lastUsedAt",
    cell: ({ row }) => {
      const value = row.original.lastUsedAt;

      return value ? dateFormatter.value.format(new Date(value)) : t("page.tokens.lastUsedNever");
    },
    header: t("page.tokens.columns.lastUsedAt"),
  },
  {
    header: "",
    id: "actions",
  },
];

const isCreateModalOpen = ref(false);
const isRevealModalOpen = ref(false);
const isRevokeModalOpen = ref(false);
const tokenToRevoke = ref<PatToken | null>(null);
const isCreating = ref(false);
const isRevoking = ref(false);
const newTokenName = ref("");
const revealedToken = ref<string | null>(null);
const copied = ref<"token" | "config" | null>(null);

const {
  status,
  data: tokens,
  refresh,
  error,
} = await useLazyAsyncData("admin-pat-tokens", () => getPatTokens(), {
  default: () => [],
  server: false,
});

const mcpConfigSnippet = computed(() => {
  if (!revealedToken.value) {
    return "";
  }

  return `URL: ${MCP_URL}\nHeader: Authorization: Bearer ${revealedToken.value}`;
});

const openCreateModal = () => {
  newTokenName.value = "";
  isCreateModalOpen.value = true;
};

const openRevokeModal = (token: PatToken) => {
  tokenToRevoke.value = token;
  isRevokeModalOpen.value = true;
};

const copyText = async (text: string, target: "token" | "config") => {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = target;
    setTimeout(() => {
      copied.value = null;
    }, 2000);
  } catch {
    toast.add({
      color: "danger",
      title: t("page.tokens.copyFailed"),
    });
  }
};

const confirmCreate = async () => {
  const name = newTokenName.value.trim();

  if (!name) {
    return;
  }

  isCreating.value = true;

  try {
    const created = await createPatToken(name);
    isCreateModalOpen.value = false;
    newTokenName.value = "";
    revealedToken.value = created.token;
    copied.value = null;
    isRevealModalOpen.value = true;
    await refresh();
  } catch (error_) {
    toast.add({
      color: "danger",
      title: getApiErrorMessage(error_) ?? t("page.tokens.create.failed"),
    });
  } finally {
    isCreating.value = false;
  }
};

const closeRevealModal = () => {
  isRevealModalOpen.value = false;
  revealedToken.value = null;
};

const confirmRevoke = async () => {
  if (!tokenToRevoke.value) {
    return;
  }

  isRevoking.value = true;

  try {
    await revokePatToken(tokenToRevoke.value.id);
    isRevokeModalOpen.value = false;
    tokenToRevoke.value = null;
    toast.add({
      color: "success",
      title: t("page.tokens.revoke.success"),
    });
    await refresh();
  } catch (error_) {
    toast.add({
      color: "danger",
      title: getApiErrorMessage(error_) ?? t("page.tokens.revoke.failed"),
    });
  } finally {
    isRevoking.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <template #action>
      <SButton
        icon="i-fluent-add-24-regular"
        :label="$t('page.tokens.create.button')"
        @click="openCreateModal"
      />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-4">
        <p v-if="status === 'pending'" class="text-sm text-muted">
          {{ $t("page.tokens.loading") }}
        </p>

        <SErrorState
          v-else-if="status === 'error'"
          :message="getApiErrorMessage(error) ?? $t('page.tokens.loadError')"
          @retry="refresh()"
        />

        <template v-else>
          <p v-if="tokens.length > 0" class="text-sm text-muted">
            {{ $t("page.tokens.tokensCount", { count: tokens.length }, tokens.length) }}
          </p>

          <div
            v-if="tokens.length === 0"
            class="flex flex-col items-start gap-4 rounded-lg border border-default p-6"
          >
            <div class="flex flex-col gap-2">
              <h2 class="text-lg font-semibold">
                {{ $t("page.tokens.empty.title") }}
              </h2>
              <p class="text-sm text-muted">
                {{ $t("page.tokens.empty.description") }}
              </p>
            </div>
            <SButton
              icon="i-fluent-add-24-regular"
              :label="$t('page.tokens.create.button')"
              @click="openCreateModal"
            />
          </div>

          <ClientOnly>
            <STable v-if="tokens.length > 0" :data="tokens" :columns="columns" sticky>
              <template #actions-cell="{ row }">
                <SButton
                  variant="tertiary"
                  danger
                  size="sm"
                  icon="i-fluent-delete-24-regular"
                  :aria-label="$t('page.tokens.revoke.title')"
                  @click="openRevokeModal(row.original)"
                />
              </template>
            </STable>
          </ClientOnly>
        </template>
      </div>
    </DashboardContent>

    <SModal
      v-model:open="isCreateModalOpen"
      :title="$t('page.tokens.create.title')"
      :dismissible="!isCreating"
    >
      <template #body>
        <form @submit.prevent="confirmCreate">
          <SFormField :label="$t('page.tokens.create.nameLabel')" required>
            <SInput
              v-model="newTokenName"
              :placeholder="$t('page.tokens.create.namePlaceholder')"
              :maxlength="TOKEN_NAME_MAX_LENGTH"
              class="w-full"
              autofocus
            />
          </SFormField>
        </form>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-key-24-regular"
          :label="$t('page.tokens.create.submit')"
          :loading="isCreating"
          :disabled="!newTokenName.trim()"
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

    <SModal
      v-model:open="isRevealModalOpen"
      :title="$t('page.tokens.reveal.title')"
      :dismissible="false"
    >
      <template #body>
        <div class="flex flex-col gap-4">
          <p class="text-sm text-warning">
            {{ $t("page.tokens.reveal.warning") }}
          </p>

          <SFormField :label="$t('page.tokens.reveal.tokenLabel')">
            <div class="flex flex-row gap-2">
              <SScrollArea
                orientation="horizontal"
                class="min-w-0 flex-1 rounded border border-default bg-muted"
              >
                <code class="block px-3 py-2 font-mono text-sm">{{ revealedToken }}</code>
              </SScrollArea>
              <SButton
                :icon="copied === 'token' ? 'i-lucide-copy-check' : 'i-lucide-copy'"
                :label="
                  copied === 'token'
                    ? $t('page.tokens.reveal.copied')
                    : $t('page.tokens.reveal.copy')
                "
                variant="secondary"
                class="shrink-0"
                @click="revealedToken && copyText(revealedToken, 'token')"
              />
            </div>
          </SFormField>

          <div class="flex flex-col gap-2">
            <p class="text-sm font-medium">
              {{ $t("page.tokens.reveal.configHint") }}
            </p>
            <div class="flex flex-col gap-2">
              <SScrollArea orientation="horizontal" class="rounded border border-default bg-muted">
                <pre class="p-3 font-mono text-sm">{{ mcpConfigSnippet }}</pre>
              </SScrollArea>
              <SButton
                :icon="copied === 'config' ? 'i-lucide-copy-check' : 'i-lucide-copy'"
                :label="
                  copied === 'config'
                    ? $t('page.tokens.reveal.copied')
                    : $t('page.tokens.reveal.copyConfig')
                "
                variant="secondary"
                size="sm"
                class="self-start"
                @click="copyText(mcpConfigSnippet, 'config')"
              />
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <SButton :label="$t('page.tokens.reveal.dismiss')" @click="closeRevealModal" />
      </template>
    </SModal>

    <SModal
      v-model:open="isRevokeModalOpen"
      :title="$t('page.tokens.revoke.title')"
      :dismissible="!isRevoking"
    >
      <template #body>
        <p>
          {{
            $t("page.tokens.revoke.confirm", {
              name: tokenToRevoke?.name ?? "",
            })
          }}
        </p>
      </template>
      <template #footer>
        <SButton
          icon="i-fluent-delete-24-regular"
          danger
          :label="$t('page.tokens.revoke.confirmButton')"
          :loading="isRevoking"
          @click="confirmRevoke"
        />
        <SButton
          variant="secondary"
          :label="$t('common.cancel')"
          :disabled="isRevoking"
          @click="isRevokeModalOpen = false"
        />
      </template>
    </SModal>
  </NuxtLayout>
</template>
