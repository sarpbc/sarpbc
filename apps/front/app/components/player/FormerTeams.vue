<script lang="ts" setup>
import { teamPath } from "@sarpbc/utils";
import type { ContractRole, PlayerContract } from "@sarpbc/types";

const { contracts } = defineProps<{
  contracts: PlayerContract[];
}>();

const { t, locale } = useI18n();

const headingId = "player-former-teams-title";

const mediumDate = computed(() => mediumDateFormatter(locale.value));

const formatContractDate = (dateStr: string | null) =>
  dateStr ? mediumDate.value.format(new Date(dateStr)) : t("page.player.slug.contractDateUnknown");

const roleLabel = (role: ContractRole) => t(`common.contractRole.${role}`);
</script>

<template>
  <section :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <h2 :id="headingId">
          {{ t("page.player.slug.formerTeams") }}
        </h2>
      </template>
      <HubCard>
        <HubListItem v-for="contract in contracts" :key="contract.id" class="gap-3">
          <TeamImg :team-name="contract.team.name" :logo="contract.team" size="sm" />
          <div class="flex-1 min-w-0">
            <SLink
              :to="$localePath(teamPath(contract.team.slug))"
              class="block w-fit max-w-full truncate text-sm font-medium"
            >
              {{ contract.team.name }}
            </SLink>
            <div class="flex gap-x-3 text-xs text-muted">
              <span v-if="contract.role !== 'active'" class="shrink-0">{{
                roleLabel(contract.role)
              }}</span>
              <span class="truncate">
                {{ formatContractDate(contract.startDate) }}
                {{ t("page.player.slug.contractTo") }}
                {{ formatContractDate(contract.endDate) }}
              </span>
            </div>
          </div>
        </HubListItem>
      </HubCard>
    </HubRail>
  </section>
</template>
