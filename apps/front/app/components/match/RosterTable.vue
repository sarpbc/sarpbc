<script lang="ts" setup>
import type { MatchLineup, MatchLineupPlayer } from "@sarpbc/types";
import { participantLogo, participantName, playerPath, teamPath } from "@sarpbc/utils";
import type { TournamentParticipant } from "~/types/tournament";
import { STARTGG_URL } from "~/composables/prizes";

const {
  participants,
  lineups,
  startgg = false,
} = defineProps<{
  participants: TournamentParticipant[];
  lineups: MatchLineup[];
  startgg?: boolean;
}>();

const { t } = useI18n();

const columns = computed(() =>
  participants.map((participant) => ({
    participant,
    players:
      lineups.find((lineup) => lineup.participantId === participant.id)?.players ??
      (participant.players ?? []).map((player) => ({
        ...player,
        standIn: false,
      })),
  })),
);

const hasStandIn = computed(() =>
  lineups.some((lineup) => lineup.players.some((player) => player.standIn)),
);

const showCredit = computed(() => startgg && lineups.length > 0);
</script>

<template>
  <div class="flex min-w-0 flex-col gap-6">
    <section v-for="column in columns" :key="column.participant.id" class="flex min-w-0 flex-col">
      <h3 class="flex h-row items-center gap-2 px-2 text-sm text-default">
        <TeamImg
          :team-name="participantName(column.participant)"
          :logo="participantLogo(column.participant)"
          size="xs"
        />
        <SLink
          v-if="column.participant.team?.slug"
          :to="$localePath(teamPath(column.participant.team.slug))"
          class="truncate"
        >
          {{ participantName(column.participant) }}
        </SLink>
        <span v-else class="truncate">{{ participantName(column.participant) }}</span>
      </h3>
      <ul v-if="column.players.length" class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <li v-for="player in column.players" :key="player.slug" class="min-w-0">
          <SLink
            :to="$localePath(playerPath(player.slug))"
            class="interactive-surface flex min-w-0 flex-col gap-2 rounded-control p-1.5"
          >
            <PlayerImg :player-name="player.name" :img="player.imageUrl" size="lg" />
            <span class="flex min-w-0 items-center gap-2 px-0.5">
              <FlagIcon :nationality="player.nationality" class="shrink-0" />
              <span class="truncate text-sm text-default">{{ player.name }}</span>
              <SBadge v-if="player.standIn" class="ml-auto shrink-0">
                {{ t("page.match.detail.lineups.standIn") }}
              </SBadge>
            </span>
          </SLink>
        </li>
      </ul>
      <p v-else class="flex h-row items-center px-2 text-sm text-muted">
        {{ t("page.match.detail.noRoster") }}
      </p>
    </section>
    <p v-if="hasStandIn" class="flex h-row items-center px-2 text-xs text-muted">
      {{ t("page.match.detail.lineups.standInHint") }}
    </p>
    <p v-if="showCredit" class="flex h-row items-center px-2 text-xs text-muted">
      <span>
        {{ t("common.prizes.dataFrom") }}
        <SLink :to="STARTGG_URL" external target="_blank">start.gg</SLink>
      </span>
    </p>
  </div>
</template>
