<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { CircuitSummary } from "@sarpbc/types";

const { t } = useI18n();
const localePath = useLocalePath();

const columns: TableColumn<CircuitSummary>[] = [
  { accessorKey: "name", header: t("page.circuits.form.name") },
  { accessorKey: "slug", header: t("page.circuits.form.slug") },
  {
    cell: ({ row }) => row.original.qualificationSpots ?? "—",
    header: t("page.circuits.form.qualificationSpots"),
    id: "qualificationSpots",
  },
  { header: "", id: "actions" },
];
</script>

<template>
  <DashboardCrudList
    prefix="page.circuits"
    :columns="columns"
    :load="getCircuits"
    :create="createCircuit"
    :remove="(target) => deleteCircuit(target.id)"
    :delete-message="(target) => t('page.circuits.delete.confirm', { name: target.name })"
  >
    <template #name-cell="{ row }">
      <SLink :to="localePath(`/circuits/${row.original.id}`)" class="font-medium">
        {{ row.original.name }}
      </SLink>
    </template>
    <template #form="{ submitLabel, loading, submit }">
      <CircuitForm :submit-label="submitLabel" :loading="loading" @submit="submit" />
    </template>
  </DashboardCrudList>
</template>
