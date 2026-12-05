<script lang="ts" setup>
import { playerPath, teamPath } from "@sarpbc/utils";
import type { AirRiddleAnswer } from "@sarpbc/types";

const { answer, won, attempts } = defineProps<{
  answer: AirRiddleAnswer;
  won: boolean;
  attempts: number;
}>();
</script>

<template>
  <div class="flex flex-col items-center text-center">
    <p class="text-xs text-muted">
      {{
        won
          ? $t("page.game.airriddle.guessedInAttempts", { attempts }, attempts)
          : $t("page.game.airriddle.answerLost")
      }}
    </p>
    <p class="mt-2 flex items-center gap-2.5">
      <PlayerImg
        v-if="answer.player?.imageUrl"
        :player-name="answer.name"
        :img="answer.player.imageUrl"
        size="list"
      />
      <span class="text-2xl leading-none font-medium tracking-tight text-highlighted">
        {{ answer.name }}
      </span>
    </p>
    <p
      v-if="answer.player"
      class="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted"
    >
      <FlagIcon
        v-if="answer.player.nationality"
        :nationality="answer.player.nationality"
        size="md"
      />
      <SLink
        v-if="answer.player.team"
        :to="$localePath(teamPath(answer.player.team.slug))"
        class="flex items-center gap-1.5 hover:text-highlighted"
      >
        <TeamImg :team-name="answer.player.team.name" :logo="answer.player.team" size="xs" />
        {{ answer.player.team.name }}
      </SLink>
      <SLink
        :to="$localePath(playerPath(answer.player.slug))"
        class="text-default decoration-dashed decoration-1 underline underline-offset-3 hover:text-highlighted"
      >
        {{ $t("page.game.airriddle.viewProfile") }}
      </SLink>
    </p>
  </div>
</template>
