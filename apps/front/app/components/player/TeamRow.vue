<script lang="ts" setup>
import { teamPath, tournamentEventPath } from "@sarpbc/utils";
import type { PlayerContract } from "@sarpbc/types";
import { WIN_CATEGORIES } from "~/utils/contract-wins";
import type { ContractWin } from "~/utils/contract-wins";

const { contract, wins, open } = defineProps<{
  contract: PlayerContract;
  wins: ContractWin[];
  open: boolean;
}>();

const emit = defineEmits<{ toggle: [] }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();

const winsId = useId();

const mediumDate = computed(() => mediumDateFormatter(locale.value));

const range = computed(() => {
  const start = mediumDate.value.format(new Date(contract.startDate));

  const end = contract.endDate
    ? mediumDate.value.format(new Date(contract.endDate))
    : t("page.player.slug.teams.present");

  return `${start} – ${end}`;
});

const summary = computed(() => {
  const counts = WIN_CATEGORIES.map((category) => ({
    count: wins.filter((win) => win.category === category).length,
    key: category,
  })).filter(({ count }) => count > 0);

  const [only] = counts;

  const entries =
    counts.length === 1 && only?.key === "other" ? [{ count: only.count, key: "titles" }] : counts;

  return entries.map(({ count, key }) => ({
    count,
    key,
    label: t(`page.player.slug.teams.summary.${key}`, count),
  }));
});

const toggle = () => {
  if (wins.length > 0) {
    emit("toggle");
  }
};
</script>

<template>
  <li class="row-separator">
    <div
      class="flex min-h-row flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2 sm:flex-nowrap"
      :class="wins.length > 0 && 'interactive-surface cursor-pointer'"
      @click="toggle"
    >
      <SLink
        :to="localePath(teamPath(contract.team.slug))"
        class="flex shrink-0"
        :aria-label="contract.team.name"
        @click.stop
      >
        <TeamImg :team-name="contract.team.name" :logo="contract.team" size="sm" />
      </SLink>
      <div class="min-w-0 flex-1">
        <SLink
          :to="localePath(teamPath(contract.team.slug))"
          class="block w-fit max-w-full truncate text-sm font-medium"
          translate="no"
          @click.stop
        >
          {{ contract.team.name }}
        </SLink>
        <div class="flex gap-x-3 text-xs text-muted">
          <span v-if="contract.role !== 'active'" class="shrink-0">
            {{ t(`common.contractRole.${contract.role}`) }}
          </span>
          <time :datetime="contract.startDate" class="truncate tabular-nums">{{ range }}</time>
        </div>
      </div>
      <template v-if="wins.length > 0">
        <span
          class="flex shrink-0 gap-x-3 text-xs text-muted max-sm:order-last max-sm:basis-full max-sm:pl-13"
        >
          <span v-for="{ count, key, label } in summary" :key="key">
            <span class="font-medium text-highlighted tabular-nums">{{ count }}</span>
            {{ label }}
          </span>
        </span>
        <SButton
          variant="tertiary"
          size="sm"
          icon="i-fluent-chevron-down-24-regular"
          class="transition-transform duration-150 ease-out motion-reduce:transition-none"
          :class="open && 'rotate-180'"
          :aria-label="t('page.player.slug.teams.wins', { team: contract.team.name })"
          :aria-expanded="open"
          :aria-controls="winsId"
          @click.stop="toggle"
        />
      </template>
    </div>
    <div
      v-if="wins.length > 0"
      :id="winsId"
      class="team-wins"
      :data-open="open || undefined"
      :inert="!open"
    >
      <ul class="min-h-0 overflow-hidden pl-15">
        <li
          v-for="{ event } in wins"
          :key="event.id"
          class="flex min-w-0 items-center gap-1 pb-1 text-xs last:pb-2"
        >
          <Icon name="i-fluent-trophy-16-regular" class="shrink-0 text-muted" />
          <SLink
            :to="localePath(tournamentEventPath(event.slug))"
            class="min-w-0 truncate text-muted"
            translate="no"
          >
            {{ event.name }}
          </SLink>
        </li>
      </ul>
    </div>
  </li>
</template>

<style scoped>
.team-wins {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--sb-duration-fast) var(--sb-ease-out);
}

.team-wins[data-open] {
  grid-template-rows: 1fr;
}

@media (prefers-reduced-motion: reduce) {
  .team-wins {
    transition: none;
  }
}
</style>
