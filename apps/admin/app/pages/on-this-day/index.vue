<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { OnThisDayFact } from "@sarpbc/types";
import { tournamentStageLabel } from "@sarpbc/utils";

const { t, locale } = useI18n();

const columns: TableColumn<OnThisDayFact>[] = [
  { header: t("page.onThisDay.table.date"), id: "date" },
  { accessorKey: "textEn", header: t("page.onThisDay.table.text") },
  { header: t("page.onThisDay.table.link"), id: "link" },
  { header: "", id: "actions" },
];

const dayFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "long", timeZone: "UTC" }),
);

const dateLabel = (fact: OnThisDayFact) => {
  const day = dayFormat.value.format(new Date(Date.UTC(2024, fact.month - 1, fact.day)));

  return fact.year ? `${day} ${fact.year}` : day;
};

const linkLabel = (link: NonNullable<OnThisDayFact["link"]>) =>
  `${t(`page.onThisDay.form.link.kinds.${link.kind}`)} · ${link.kind === "tournament" ? tournamentStageLabel(link) : link.name}`;
</script>

<template>
  <DashboardCrudList
    icon="i-fluent-calendar-star-24-regular"
    prefix="page.onThisDay"
    :columns="columns"
    :load="getOnThisDayFacts"
    :create="createOnThisDayFact"
    :update="updateOnThisDayFact"
    :remove="(target) => deleteOnThisDayFact(target.id)"
    :delete-message="(target) => t('page.onThisDay.delete.confirm', { date: dateLabel(target) })"
  >
    <template #date-cell="{ row }">
      <span class="whitespace-nowrap tabular-nums">{{ dateLabel(row.original) }}</span>
    </template>
    <template #textEn-cell="{ row }">
      <div class="flex max-w-md flex-col gap-1 whitespace-normal">
        <span>{{ row.original.textEn }}</span>
        <span class="text-muted" lang="fr">{{ row.original.textFr }}</span>
      </div>
    </template>
    <template #link-cell="{ row }">
      <div v-if="row.original.link" class="flex flex-col items-start gap-1">
        <span class="text-sm" translate="no">{{ linkLabel(row.original.link) }}</span>
        <SBadge v-if="row.original.link.source === 'startgg'" color="warning">
          {{ $t("page.onThisDay.table.hiddenStartgg") }}
        </SBadge>
      </div>
      <span v-else class="text-sm text-muted">{{ $t("page.onThisDay.table.noLink") }}</span>
    </template>
    <template #form="{ editing, submitLabel, loading, submit }">
      <OnThisDayFactForm
        :key="editing?.id ?? 'new'"
        :fact="editing ?? undefined"
        :submit-label="submitLabel"
        :loading="loading"
        @submit="submit"
      />
    </template>
  </DashboardCrudList>
</template>
