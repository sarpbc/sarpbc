<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { PandascoreExclusion } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();
const dateFormatter = useDateFormatter({ dateStyle: "medium", timeStyle: "short" });

const { data, status, error, refresh } = await useLazyAsyncData(
  "admin-pandascore-exclusions",
  () => getPandascoreExclusions(),
  { default: () => [], server: false },
);

const breadcrumbItems = computed(() => [
  { label: t("page.tournaments.title"), to: localePath("/tournaments") },
  { label: t("page.tournaments.exclusions.title") },
]);

const columns: TableColumn<PandascoreExclusion>[] = [
  { accessorKey: "name", header: t("page.tournaments.exclusions.columns.name") },
  { header: t("page.tournaments.exclusions.columns.kind"), id: "kind" },
  { accessorKey: "pandascoreId", header: t("page.tournaments.exclusions.columns.pandascoreId") },
  { header: t("page.tournaments.exclusions.columns.excludedBy"), id: "excludedBy" },
  { header: t("page.tournaments.exclusions.columns.createdAt"), id: "createdAt" },
  { header: "", id: "actions", meta: { align: "end" } },
];

const liftingKey = ref<string | null>(null);

const keyOf = ({ kind, pandascoreId }: PandascoreExclusion) => `${kind}:${pandascoreId}`;

const lift = async (exclusion: PandascoreExclusion) => {
  liftingKey.value = keyOf(exclusion);

  try {
    await liftPandascoreExclusion(exclusion.kind, exclusion.pandascoreId);
    toast.add({
      color: "success",
      title: t("page.tournaments.exclusions.lifted", { name: exclusion.name }),
    });
    await refresh();
  } catch (liftError) {
    reportError(liftError, t("page.tournaments.exclusions.liftFailed"));
  } finally {
    liftingKey.value = null;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-4">
        <p class="max-w-2xl text-sm text-muted">
          {{ $t("page.tournaments.exclusions.subtitle") }}
        </p>

        <SErrorState
          v-if="status === 'error'"
          :message="getApiErrorMessage(error) ?? $t('page.tournaments.exclusions.loadError')"
          @retry="refresh()"
        />

        <ClientOnly v-else>
          <STable :data="data" :columns="columns" :loading="status === 'pending'" sticky>
            <template #empty>
              {{ $t("page.tournaments.exclusions.empty") }}
            </template>
            <template #kind-cell="{ row }">
              <SBadge color="neutral">
                {{ $t(`page.tournaments.exclusions.kinds.${row.original.kind}`) }}
              </SBadge>
            </template>
            <template #excludedBy-cell="{ row }">
              {{ row.original.excludedBy?.name ?? "-" }}
            </template>
            <template #createdAt-cell="{ row }">
              {{ dateFormatter.format(new Date(row.original.createdAt)) }}
            </template>
            <template #actions-cell="{ row }">
              <SButton
                variant="secondary"
                icon="i-fluent-arrow-undo-24-regular"
                :label="$t('page.tournaments.exclusions.lift')"
                :loading="liftingKey === keyOf(row.original)"
                :disabled="liftingKey !== null && liftingKey !== keyOf(row.original)"
                @click="lift(row.original)"
              />
            </template>
          </STable>
        </ClientOnly>
      </div>
    </DashboardContent>
  </NuxtLayout>
</template>
