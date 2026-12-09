<script lang="ts" setup>
const LATEST_TRANSFERS = 5;

const { team = null, stacked = false } = defineProps<{
  team?: string | null;
  stacked?: boolean;
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const { transfers, pending, error, refresh } = useLatestTransfers(
  () => team ?? undefined,
  LATEST_TRANSFERS,
);

const headingId = computed(() => (team ? "team-transfers-title" : "latest-transfers-title"));

const visible = computed(
  () => !team || pending.value || Boolean(error.value) || transfers.value.length > 0,
);

const allTransfersPath = computed(() => ({
  path: localePath("/transfers"),
  query: team ? { team } : {},
}));
</script>

<template>
  <section v-if="visible" :aria-labelledby="headingId">
    <HubRail :to="allTransfersPath">
      <template #title>
        <span :id="headingId">{{ t("components.transfer.latest.title") }}</span>
      </template>

      <HubCard v-if="pending" aria-live="polite">
        <span class="sr-only">{{ t("common.loading") }}</span>
        <HubListItem v-for="index in LATEST_TRANSFERS" :key="index" class="gap-3">
          <SSkeleton class="h-3 w-20 shrink-0" />
          <SSkeleton class="size-7 shrink-0" />
          <SSkeleton class="h-3 max-w-40 flex-1" />
          <SSkeleton class="h-3 w-20" />
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('components.transfer.latest.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="transfers.length > 0">
        <TransferRow
          v-for="transfer in transfers"
          :key="transfer.id"
          :transfer="transfer"
          :stacked
          :team-context="Boolean(team)"
        />
      </HubCard>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-people-swap-24-regular"
          :title="t('components.transfer.empty.title')"
          :hint="t('components.transfer.empty.hint')"
        />
      </HubCard>
    </HubRail>
  </section>
</template>
