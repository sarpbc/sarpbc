<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { SeasonSummary } from "@sarpbc/types";

const { t } = useI18n();
const localePath = useLocalePath();

const columns: TableColumn<SeasonSummary>[] = [
  { accessorKey: "name", header: t("page.seasons.form.name") },
  { accessorKey: "slug", header: t("page.seasons.form.slug") },
  { header: "", id: "actions" },
];
</script>

<template>
  <DashboardCrudList
    prefix="page.seasons"
    :columns="columns"
    :load="getSeasons"
    :create="createSeason"
    :remove="(target) => deleteSeason(target.id)"
    :delete-message="(target) => t('page.seasons.delete.confirm', { name: target.name })"
  >
    <template #name-cell="{ row }">
      <SLink :to="localePath(`/seasons/${row.original.id}`)" class="font-medium">
        {{ row.original.name }}
      </SLink>
    </template>
    <template #slug-cell="{ row }">
      <span v-if="row.original.slug" class="font-mono text-sm" translate="no">
        {{ row.original.slug }}
      </span>
      <span v-else class="text-sm text-muted">{{ $t("page.seasons.unpublished") }}</span>
    </template>
    <template #form="{ submitLabel, loading, submit }">
      <SeasonForm :submit-label="submitLabel" :loading="loading" @submit="submit" />
    </template>
  </DashboardCrudList>
</template>
