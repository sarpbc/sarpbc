<script lang="ts" setup>
import type { PlayerContract } from "@sarpbc/types";
import type { Tournament } from "~/types/tournament";
import { contractWins } from "~/utils/contract-wins";

const {
  contracts,
  wins,
  hasError = false,
} = defineProps<{
  contracts: PlayerContract[];
  wins: Tournament[];
  hasError?: boolean;
}>();

const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();

const openId = ref<string | null>(null);

const toggle = (id: string) => {
  openId.value = openId.value === id ? null : id;
};

const rows = computed(() =>
  contracts.map((contract) => ({ contract, wins: contractWins(contract, contracts, wins) })),
);
</script>

<template>
  <section :aria-label="t('page.player.slug.tabs.teams')">
    <HubCard v-if="hasError" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.player.slug.teams.error')" @retry="emit('retry')" />
    </HubCard>
    <HubCard
      v-else-if="contracts.length === 0"
      class="flex min-h-row-stack h-row-grid items-center"
    >
      <SEmptyState
        icon="i-fluent-people-team-24-regular"
        :title="t('page.player.slug.teams.empty')"
      />
    </HubCard>
    <HubCard v-else>
      <ol>
        <PlayerTeamRow
          v-for="row in rows"
          :key="row.contract.id"
          :contract="row.contract"
          :wins="row.wins"
          :open="openId === row.contract.id"
          @toggle="toggle(row.contract.id)"
        />
      </ol>
    </HubCard>
  </section>
</template>
