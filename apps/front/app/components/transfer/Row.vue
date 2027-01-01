<script lang="ts" setup>
import { isStaffContractRole, playerPath } from "@sarpbc/utils";
import { DateFormatter } from "@internationalized/date";
import type { Transfer } from "@sarpbc/types";

const { transfer, stacked = false } = defineProps<{
  transfer: Transfer;
  stacked?: boolean;
}>();

const { t, locale } = useI18n();

const dateDf = computed(
  () => new DateFormatter(locale.value, { dateStyle: "medium", timeZone: "UTC" }),
);

const date = computed(() => dateDf.value.format(new Date(transfer.date)));

const staffRole = computed(() => {
  const role = (transfer.type === "departure" ? transfer.from : transfer.to)?.role;

  return isStaffContractRole(role) ? t(`common.contractRole.${role}`) : null;
});
</script>

<template>
  <HubListItem class="group relative min-w-0 gap-3 interactive-surface">
    <time
      v-if="!stacked"
      :datetime="transfer.date"
      class="hidden w-24 shrink-0 truncate text-xs text-muted tabular-nums sm:block"
    >
      {{ date }}
    </time>
    <SLink
      :to="$localePath(playerPath(transfer.player.slug))"
      class="flex min-w-0 flex-1 items-center gap-2 after:absolute after:inset-0"
    >
      <PlayerImg
        :player-name="transfer.player.name"
        :img="transfer.player.imageUrl || undefined"
        size="list"
      />
      <span class="flex min-w-0 flex-col">
        <span class="flex min-w-0 items-center gap-2">
          <span class="truncate text-sm font-medium">{{ transfer.player.name }}</span>
          <FlagIcon
            v-if="!stacked && transfer.player.nationality"
            :nationality="transfer.player.nationality"
            size="md"
            class="shrink-0"
          />
        </span>
        <span
          v-if="staffRole || !stacked"
          class="flex gap-3 truncate text-xs font-normal text-muted tabular-nums"
          :class="{ 'sm:hidden': !staffRole }"
        >
          <span v-if="staffRole">{{ staffRole }}</span>
          <time v-if="!stacked" :datetime="transfer.date" class="sm:hidden">{{ date }}</time>
        </span>
      </span>
    </SLink>
    <span class="flex shrink-0 items-center">
      <TransferSide :side="transfer.from" />
      <Icon
        name="i-fluent-arrow-right-24-regular"
        class="size-3.5 shrink-0 text-dimmed"
        aria-hidden="true"
      />
      <TransferSide :side="transfer.to" />
    </span>
  </HubListItem>
</template>
