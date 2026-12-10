<script setup lang="ts">
import { participantLogo, participantName, playerPath, teamPath } from "@sarpbc/utils";
import type { TournamentParticipant } from "~/types/tournament";
import { shortTeamName } from "~/utils/short-team-name";

const { t } = useI18n();

const { participant, candidates, winner } = defineProps<{
  participant: TournamentParticipant | undefined;
  candidates: readonly [string, string] | undefined;
  winner: boolean | undefined;
}>();

const name = computed(() => (participant ? participantName(participant) : ""));

const href = computed(() => {
  if (participant?.team) {
    return participant.team.slug ? teamPath(participant.team.slug) : null;
  }

  const [player, ...others] = participant?.players ?? [];

  return player && others.length === 0 ? playerPath(player.slug) : null;
});

const nameClass = computed(() => {
  if (winner === undefined) {
    return "font-medium text-highlighted";
  }

  return winner ? "font-medium text-highlighted" : "text-muted";
});
</script>

<template>
  <div class="flex flex-col items-center justify-center">
    <SLink
      v-if="href"
      :to="$localePath(href)"
      class="flex max-w-full flex-col items-center justify-center gap-2 text-center text-balance wrap-anywhere"
      :class="nameClass"
    >
      <TeamImg :team-name="name" :logo="participant && participantLogo(participant)" size="md" />
      {{ name }}
    </SLink>
    <span
      v-else-if="participant && !participant.team && name"
      class="flex max-w-full flex-col items-center justify-center gap-2 text-center text-balance wrap-anywhere"
      :class="nameClass"
    >
      <TeamImg :team-name="name" size="md" />
      {{ name }}
    </span>
    <i18n-t
      v-else-if="candidates"
      keypath="components.match.eitherTeam"
      tag="span"
      scope="global"
      class="flex max-w-full flex-col items-center text-center text-muted wrap-anywhere"
    >
      <template #teamA>
        <span class="text-balance">{{ shortTeamName(candidates[0]) }}</span>
      </template>
      <template #teamB>
        <span class="text-balance">{{ shortTeamName(candidates[1]) }}</span>
      </template>
    </i18n-t>
    <span v-else class="block truncate text-center text-muted">{{
      t("page.match.detail.unknownTeam")
    }}</span>
  </div>
</template>
