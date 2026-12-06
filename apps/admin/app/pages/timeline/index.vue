<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { StaffTimelineEntry } from "@sarpbc/types";

const { t, locale } = useI18n();

const columns: TableColumn<StaffTimelineEntry>[] = [
  { header: t("page.timeline.table.date"), id: "date" },
  { header: t("page.timeline.table.kind"), id: "kind" },
  { accessorKey: "nameEn", header: t("page.timeline.table.name") },
  { header: "", id: "actions" },
];

const dayFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
      year: "numeric",
    }),
);
</script>

<template>
  <DashboardCrudList
    prefix="page.timeline"
    :columns="columns"
    :load="getTimelineEntries"
    :create="createTimelineEntry"
    :update="updateTimelineEntry"
    :remove="(target) => deleteTimelineEntry(target.id)"
    :delete-message="(target) => t('page.timeline.delete.confirm', { name: target.nameEn })"
  >
    <template #date-cell="{ row }">
      <span class="whitespace-nowrap tabular-nums">
        {{ dayFormat.format(new Date(row.original.date)) }}
      </span>
    </template>
    <template #kind-cell="{ row }">
      <SBadge :color="row.original.kind === 'patch' ? 'info' : 'warning'">
        {{ $t(`page.timeline.kinds.${row.original.kind}`) }}
      </SBadge>
    </template>
    <template #nameEn-cell="{ row }">
      <div class="flex max-w-md flex-col gap-1 whitespace-normal">
        <span>{{ row.original.nameEn }}</span>
        <span class="text-muted" lang="fr">{{ row.original.nameFr }}</span>
      </div>
    </template>
    <template #form="{ editing, submitLabel, loading, submit }">
      <TimelineEntryForm
        :key="editing?.id ?? 'new'"
        :entry="editing ?? undefined"
        :submit-label="submitLabel"
        :loading="loading"
        @submit="submit"
      />
    </template>
  </DashboardCrudList>
</template>
