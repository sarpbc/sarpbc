<script lang="ts" setup>
import type { Player } from "@sarpbc/types";
import { playerPath } from "@sarpbc/utils";

const { players } = defineProps<{
  players: Player[];
}>();

const { t } = useI18n();

const headingId = "team-roster-title";
</script>

<template>
  <section class="flex flex-col" :aria-labelledby="headingId">
    <h2 :id="headingId" class="flex h-row items-end pb-2 pl-2 text-sm font-medium text-highlighted">
      {{ t("page.team.slug.players") }}
    </h2>

    <div v-if="players.length" class="grid flex-1 grid-cols-3 gap-2">
      <SLink
        v-for="player in players"
        :key="player.id"
        :to="$localePath(playerPath(player.slug))"
        class="interactive-surface flex min-w-0 touch-manipulation flex-col gap-2 p-1"
      >
        <PlayerImg :player-name="player.name" :img="player.imageUrl" size="lg" />
        <span class="flex min-w-0 items-center gap-2 px-0.5">
          <FlagIcon :nationality="player.nationality" class="shrink-0" />
          <span class="truncate text-sm text-default">{{ player.name }}</span>
        </span>
      </SLink>
    </div>

    <div
      v-else
      class="flex flex-1 flex-col items-center justify-center gap-2 rounded-surface bg-muted py-8 px-4 text-center"
    >
      <Icon name="i-fluent-people-team-24-regular" class="text-3xl text-muted" />
      <p class="text-sm text-muted text-pretty">
        {{ t("page.team.slug.roster.empty") }}
      </p>
      <p class="text-xs text-muted text-pretty">
        {{ t("page.team.slug.roster.emptyHint") }}
      </p>
    </div>
  </section>
</template>
