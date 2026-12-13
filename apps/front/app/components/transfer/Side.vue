<script lang="ts" setup>
import { isStaffContractRole, teamPath } from "@sarpbc/utils";
import type { TransferSide } from "@sarpbc/types";

const { side } = defineProps<{
  side: TransferSide | null;
}>();

const { t } = useI18n();

const caption = computed(() =>
  side && side.role !== "active" && !isStaffContractRole(side.role)
    ? t(`common.contractRole.${side.role}`)
    : null,
);
</script>

<template>
  <span class="flex w-14 shrink-0 flex-col items-center gap-0.5">
    <SLink
      v-if="side"
      :to="$localePath(teamPath(side.team.slug))"
      :title="side.team.name"
      class="flex"
    >
      <TeamImg :team-name="side.team.name" :logo="side.team" size="list" />
      <span class="sr-only">{{ side.team.name }}</span>
    </SLink>
    <span
      v-else
      class="flex size-7 items-center justify-center rounded-control border border-dashed border-accented"
      :title="t('components.transfer.noTeam')"
    >
      <Icon name="i-fluent-shield-24-regular" class="size-4 text-dimmed" aria-hidden="true" />
      <span class="sr-only">{{ t("components.transfer.noTeam") }}</span>
    </span>
    <!-- design-token: 12px would truncate the role in the w-14 transfer column -->
    <span v-if="caption" class="max-w-full truncate text-[10px] leading-3 text-muted">
      {{ caption }}
    </span>
  </span>
</template>
