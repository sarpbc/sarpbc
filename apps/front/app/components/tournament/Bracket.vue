<script lang="ts" setup>
import type { TournamentDetail } from "@sarpbc/types";
import { buildTournamentBracketView } from "~/utils/bracket/build-view";

interface Props {
  tournament: TournamentDetail;
}

const { tournament } = defineProps<Props>();

const bracketView = computed(() => buildTournamentBracketView(tournament));

const gridLayout = computed(
  () => bracketView.value.doubleEliminationLayout ?? bracketView.value.upperLayout,
);

const expanded = ref(false);
</script>

<template>
  <div class="w-full flex flex-col gap-6">
    <p v-if="!tournament.matches.length" class="text-sm text-muted">
      {{ $t("page.tournaments.id.bracketEmpty") }}
    </p>

    <template v-else-if="bracketView.format === 'flat-stage'">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <TournamentFlatMatchRow
          v-for="match in bracketView.flatMatches"
          :key="match.id"
          :match="match"
          :tournament-id="tournament.id"
        />
      </div>
    </template>

    <template v-else-if="bracketView.format === 'bracket-missing-links'">
      <p class="text-sm text-muted">
        {{ $t("components.tournament.bracket.missingLinks") }}
      </p>
      <section
        v-for="group in bracketView.groupedMatches"
        :key="group.round"
        class="flex flex-col gap-2"
      >
        <h3 class="text-sm font-medium text-highlighted">
          {{ group.round }}
        </h3>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <TournamentFlatMatchRow
            v-for="match in group.matches"
            :key="match.id"
            :match="match"
            :tournament-id="tournament.id"
          />
        </div>
      </section>
    </template>

    <div v-else-if="gridLayout" class="flex flex-col gap-2">
      <div class="hidden justify-end md:flex">
        <SModal v-model:open="expanded" size="full" :title="$t('page.tournaments.id.bracketTitle')">
          <SButton variant="tertiary" size="sm" icon="i-lucide-maximize-2">
            {{ $t("components.tournament.bracket.expand") }}
          </SButton>
          <template #body>
            <TournamentBracketGrid :layout="gridLayout" :tournament-id="tournament.id" />
          </template>
        </SModal>
      </div>
      <TournamentBracketGrid :layout="gridLayout" :tournament-id="tournament.id" />
    </div>
  </div>
</template>
