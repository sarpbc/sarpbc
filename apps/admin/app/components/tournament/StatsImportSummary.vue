<script lang="ts" setup>
import type { StatsImport, StatsImportItem, StatsImportStatus } from "@sarpbc/types";

const { statsImport, items } = defineProps<{
  statsImport: StatsImport;
  items: StatsImportItem[];
}>();

const { t, locale } = useI18n();

const dateFormatter = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }),
);

const active = computed(() => statsImport.status === "pending" || statsImport.status === "running");

const STATUS_COLORS = {
  completed: "success",
  failed: "danger",
  pending: "info",
  running: "info",
} as const satisfies Record<StatsImportStatus, string>;

const COUNT_ORDER = [
  ["imported", "imported"],
  ["already", "already_imported"],
  ["unmatched", "unmatched"],
  ["failed", "failed"],
] as const satisfies readonly (readonly [string, StatsImportItem["status"]])[];

const counts = computed(() =>
  COUNT_ORDER.map(([key, status]) => ({
    key,
    value: items.filter((item) => item.status === status).length,
  })),
);
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <SBadge
        :color="STATUS_COLORS[statsImport.status]"
        :label="t(`page.tournaments.statsImport.status.${statsImport.status}`)"
      />
      <span class="text-muted">
        {{
          t("page.tournaments.statsImport.summary", {
            group: statsImport.groupId,
            date: dateFormatter.format(new Date(statsImport.createdAt)),
          })
        }}
      </span>
      <span v-if="statsImport.total !== null && active" class="tabular-nums text-muted">
        {{
          t("page.tournaments.statsImport.progress", {
            processed: statsImport.processed,
            total: statsImport.total,
          })
        }}
      </span>
    </div>

    <p v-if="statsImport.error" class="text-sm text-error">{{ statsImport.error }}</p>

    <dl v-if="items.length > 0" class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
      <div
        v-for="{ key, value } in counts"
        :key="key"
        class="rounded-surface bg-elevated px-3 py-2"
      >
        <dt class="text-muted">{{ t(`page.tournaments.statsImport.counts.${key}`) }}</dt>
        <dd class="text-lg font-medium tabular-nums">{{ value }}</dd>
      </div>
    </dl>
  </div>
</template>
