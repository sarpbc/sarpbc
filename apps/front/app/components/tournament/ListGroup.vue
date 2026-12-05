<script lang="ts" setup>
import type { TournamentEvent, TournamentListItem } from "@sarpbc/types";
import { tournamentEventPath, tournamentStagePath } from "@sarpbc/utils";

const { events, to = null } = defineProps<{
  events: TournamentEvent<TournamentListItem>[];
  to?: ((stage: TournamentListItem) => string) | null;
}>();

const { t, te } = useI18n();
const localePath = useLocalePath();
const { formatTournamentPrizepool } = useCurrency();

const eventMeta = (event: TournamentEvent<TournamentListItem>) => {
  const typeKey = `components.tournaments.${event.type}`;

  return [
    event.type && te(typeKey) ? t(typeKey) : "",
    formatTournamentPrizepool(event.prizepool),
  ].filter(Boolean);
};

const stageHref = (event: TournamentEvent<TournamentListItem>, stage: TournamentListItem) =>
  to ? to(stage) : localePath(tournamentStagePath(event.slug, stage.slug));
</script>

<template>
  <section class="w-full flex flex-col">
    <HubRail v-for="event in events" :key="event.id" caption="section">
      <template #caption>
        <div class="flex w-full min-w-0 items-center gap-3 pr-2">
          <h2 class="min-w-0 flex-1 truncate">
            <span v-if="to">{{ event.name }}</span>
            <SLink v-else :to="localePath(tournamentEventPath(event.slug))">
              {{ event.name }}
            </SLink>
          </h2>
          <span
            v-for="part in eventMeta(event)"
            :key="part"
            class="shrink-0 text-xs font-normal text-muted tabular-nums"
          >
            {{ part }}
          </span>
        </div>
      </template>

      <HubCard>
        <TournamentRow
          v-for="stage in event.stages"
          :key="stage.id"
          :tournament="stage"
          :to="stageHref(event, stage)"
        />
      </HubCard>
    </HubRail>
  </section>
</template>
