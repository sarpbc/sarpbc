<script lang="ts" setup>
import { Link } from "@sarpbc/design";
import { participantLogo, participantName, teamPath } from "@sarpbc/utils";
import type { MatchGameStats } from "@sarpbc/types";
import type { TournamentParticipant } from "~/types/tournament";
import { shortTeamName } from "~/utils/short-team-name";

const { games, participants } = defineProps<{
  games: MatchGameStats[];
  participants: TournamentParticipant[];
}>();

const { t } = useI18n();

const cards = computed(() =>
  games.map((game) => {
    const sides = participants.map((participant) => ({
      goals: game.teams.find((team) => team.participantId === participant.id)?.goals ?? 0,
      name: participantName(participant) || t("page.match.detail.unknownTeam"),
      participant,
    }));

    const best = Math.max(...sides.map((side) => side.goals));
    const winners = sides.filter((side) => side.goals === best);

    return {
      number: game.number,
      sides: sides.map((side) => ({
        ...side,
        won: winners.length === 1 && side.goals === best,
      })),
    };
  }),
);
</script>

<template>
  <HubCard>
    <ol class="flex flex-col">
      <li
        v-for="card in cards"
        :key="card.number"
        class="grid h-row grid-cols-[3.5rem_minmax(0,1fr)_auto_minmax(0,1fr)_3.5rem] items-center gap-x-3 border-b border-separator px-2 text-sm last:border-b-0"
      >
        <span class="text-xs text-muted">
          {{ t("page.match.detail.stats.game", { number: card.number }) }}
        </span>
        <template v-for="(side, index) in card.sides" :key="side.participant.id">
          <span
            v-if="index === 1"
            class="flex items-center gap-1.5 tabular-nums"
            aria-hidden="true"
          >
            <span :class="card.sides[0]?.won ? 'font-medium text-highlighted' : 'text-muted'">
              {{ card.sides[0]?.goals }}
            </span>
            <span class="text-muted">–</span>
            <span :class="side.won ? 'font-medium text-highlighted' : 'text-muted'">
              {{ side.goals }}
            </span>
          </span>
          <component
            :is="side.participant.team?.slug ? Link : 'span'"
            :to="
              side.participant.team?.slug
                ? $localePath(teamPath(side.participant.team.slug))
                : undefined
            "
            class="flex max-w-full min-w-0 items-center gap-2"
            :class="[
              index === 0 ? 'flex-row-reverse justify-self-end' : 'justify-self-start',
              side.won ? 'font-medium text-highlighted' : 'text-muted',
            ]"
          >
            <TeamImg :team-name="side.name" :logo="participantLogo(side.participant)" size="xs" />
            <span class="truncate" :title="side.name">{{ shortTeamName(side.name) }}</span>
            <span class="sr-only">{{ side.goals }}</span>
          </component>
        </template>
        <span aria-hidden="true" />
      </li>
    </ol>
  </HubCard>
</template>
