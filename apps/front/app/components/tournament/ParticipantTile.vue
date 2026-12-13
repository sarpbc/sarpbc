<script lang="ts" setup>
import { HoverCard, Popover } from "@sarpbc/design";
import { participantLogo, playerPath, teamPath } from "@sarpbc/utils";
import type { TournamentParticipantEntry } from "~/utils/tournament-participants";

const { entry } = defineProps<{
  entry: TournamentParticipantEntry;
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const open = ref(false);

const soloPlayer = computed(() =>
  !entry.team && entry.players.length === 1 ? entry.players[0] : undefined,
);

const teamHref = computed(() => (entry.team ? localePath(teamPath(entry.team.slug)) : null));

// WARNING: a hover card removes its links from the tab order, so a tile with no team page opens its roster on click.
const overlay = computed(() => (teamHref.value ? HoverCard : Popover));

const tileClass =
  "flex w-full items-center gap-2 px-2 h-row min-h-row border-r border-b border-separator text-default interactive-surface";
</script>

<template>
  <SLink v-if="soloPlayer" :to="$localePath(playerPath(soloPlayer.slug))" :class="tileClass">
    <TeamImg :team-name="entry.name" size="sm" decorative />
    <span class="text-sm font-medium truncate">{{ entry.name }}</span>
  </SLink>

  <component :is="overlay" v-else v-model:open="open">
    <SLink v-if="teamHref" :to="teamHref" :class="tileClass" translate="no">
      <TeamImg :team-name="entry.name" :logo="participantLogo(entry)" size="sm" decorative />
      <span class="text-sm font-medium truncate">{{ entry.name }}</span>
    </SLink>
    <SButton
      v-else
      variant="tertiary"
      block
      class="h-row min-h-row justify-start gap-2 border-r border-b border-separator px-2 text-sm"
      :aria-label="t('page.tournaments.id.participants.openRoster', { team: entry.name })"
    >
      <template #leading>
        <TeamImg :team-name="entry.name" size="sm" decorative />
      </template>
      {{ entry.name }}
    </SButton>

    <template #content>
      <div class="flex w-72 flex-col">
        <SLink
          v-if="teamHref"
          :to="teamHref"
          class="flex min-w-0 items-center gap-3 px-3 py-2 text-highlighted transition-none hover:bg-elevated"
        >
          <TeamImg :team-name="entry.name" :logo="participantLogo(entry)" size="sm" decorative />
          <span class="flex-1 truncate font-medium" translate="no">{{ entry.name }}</span>
          <Icon name="i-fluent-chevron-right-24-regular" class="size-4 shrink-0 text-muted" />
        </SLink>
        <p v-else class="truncate px-3 py-2 font-medium text-highlighted" translate="no">
          {{ entry.name }}
        </p>

        <ul v-if="entry.players.length > 0" class="grid grid-cols-3">
          <li
            v-for="player in entry.players"
            :key="player.id"
            class="min-w-0 border-t border-r border-default nth-[3n]:border-r-0 last:border-r-0"
          >
            <SLink
              :to="$localePath(playerPath(player.slug))"
              class="flex h-full min-w-0 flex-col gap-2 p-2 text-muted transition-none hover:bg-elevated hover:text-highlighted"
            >
              <PlayerImg :player-name="player.name" :img="player.imageUrl" size="lg" />
              <span class="truncate text-center text-xs font-medium" translate="no">
                {{ player.name }}
              </span>
            </SLink>
          </li>
        </ul>
        <p v-else class="border-t border-default p-3 text-sm text-muted">
          {{ t("page.tournaments.id.participants.rosterEmpty") }}
        </p>
      </div>
    </template>
  </component>
</template>
