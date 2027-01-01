<script lang="ts" setup>
import { isStaffContractRole, teamPath } from "@sarpbc/utils";
import type { TransferSide } from "@sarpbc/types";

const { side } = defineProps<{
  side: TransferSide | null;
}>();

const { t } = useI18n();

const caption = computed(() => {
  if (!side) {
    return t("components.transfer.noTeam");
  }

  return side.role !== "active" && !isStaffContractRole(side.role)
    ? t(`common.contractRole.${side.role}`)
    : null;
});
</script>

<template>
  <span class="relative flex w-14 shrink-0 flex-col items-center">
    <SLink
      v-if="side"
      :to="$localePath(teamPath(side.team.slug))"
      :title="side.team.name"
      class="relative flex"
    >
      <TeamImg :team-name="side.team.name" :logo="side.team" size="list" />
      <span class="sr-only">{{ side.team.name }}</span>
    </SLink>
    <span v-else class="flex size-7 items-center justify-center">
      <Icon name="i-fluent-shield-24-regular" class="size-4/5 text-dimmed" aria-hidden="true" />
    </span>
    <!-- design-token: 12px would cover the logo it overlaps in the w-14 transfer column -->
    <span
      v-if="caption"
      class="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-default/70 px-1 text-[10px] leading-3 whitespace-nowrap text-muted backdrop-blur-xs group-hover:bg-elevated/70"
    >
      {{ caption }}
    </span>
  </span>
</template>
