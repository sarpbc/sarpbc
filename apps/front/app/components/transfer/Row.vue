<script lang="ts" setup>
import { isStaffContractRole, playerPath } from "@sarpbc/utils";
import { DateFormatter } from "@internationalized/date";
import type { Transfer } from "@sarpbc/types";

const {
  transfer,
  stacked = false,
  teamContext = false,
} = defineProps<{
  transfer: Transfer;
  stacked?: boolean;
  teamContext?: boolean;
}>();

const { t, locale } = useI18n();

const dateDf = computed(
  () => new DateFormatter(locale.value, { dateStyle: "medium", timeZone: "UTC" }),
);

const date = computed(() => dateDf.value.format(new Date(transfer.date)));

const typeLabel = computed(() =>
  transfer.type === "staff" && transfer.to
    ? t(`common.contractRole.${transfer.to.role}`)
    : t(`components.transfer.type.${transfer.type}`),
);

const showTypeLabel = computed(
  () => !teamContext || (transfer.type !== "arrival" && transfer.type !== "departure"),
);

const staffRole = computed(() => {
  const role = (transfer.type === "departure" ? transfer.from : transfer.to)?.role;

  return isStaffContractRole(role) ? t(`common.contractRole.${role}`) : null;
});
</script>

<template>
  <HubListItem class="min-w-0 gap-3">
    <time
      v-if="!stacked"
      :datetime="transfer.date"
      class="hidden w-24 shrink-0 truncate text-xs text-muted tabular-nums sm:block"
    >
      {{ date }}
    </time>
    <SLink
      :to="$localePath(playerPath(transfer.player.slug))"
      class="flex min-w-0 flex-1 items-center gap-2"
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
          v-if="!stacked"
          class="flex gap-3 truncate text-xs font-normal text-muted tabular-nums sm:hidden"
        >
          <span v-if="showTypeLabel">{{ typeLabel }}</span>
          <time :datetime="transfer.date">{{ date }}</time>
        </span>
        <span v-else-if="staffRole" class="truncate text-xs font-normal text-muted">
          {{ staffRole }}
        </span>
      </span>
    </SLink>
    <span
      v-if="!stacked"
      class="hidden w-28 shrink-0 items-center gap-1.5 text-xs text-muted sm:flex"
    >
      <Icon :name="transferTypeIcon(transfer.type)" class="size-4 shrink-0" aria-hidden="true" />
      <span :class="showTypeLabel ? 'truncate' : 'sr-only'">{{ typeLabel }}</span>
    </span>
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
