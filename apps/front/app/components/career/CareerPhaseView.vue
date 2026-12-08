<script lang="ts" setup>
import CareerEnd from "~/components/career/CareerEnd.vue";
import CareerEventCard from "~/components/career/EventCard.vue";
import CareerEventOutcome from "~/components/career/EventOutcome.vue";
import CareerOffseasonOffer from "~/components/career/OffseasonOffer.vue";
import CareerOnboarding from "~/components/career/Onboarding.vue";
import CareerSeasonIntro from "~/components/career/SeasonIntro.vue";
import CareerStageResult from "~/components/career/StageResult.vue";
import CareerStatsBar from "~/components/career/StatsBar.vue";
import CareerWorldRankings from "~/components/career/WorldRankings.vue";
import { useCareerSimulatorContext } from "~/composables/use-career-simulator";
import { ONBOARDING_STEPS } from "~/types/career";
import { showCareerStats } from "~/utils/career/career-reducer";

const emit = defineEmits<{
  share: [];
  playAgain: [];
  abandon: [];
}>();

const {
  state,
  currentEvent,
  currentTeamName,
  worldRankings,
  seasonPoints,
  qualifiedForWorlds,
  lastSplit,
  playerAge,
  canRetire,
  destinyPromptPending,
  currentTeamRank,
  currentTeamRegion,
  offseasonOffers,
  setOnboardingStep,
  setPlayerName,
  setRegion,
  setCountry,
  setRole,
  setBackground,
  completeOnboarding,
  startSeason,
  resolveEventChoice,
  continueAfterEventOutcome,
  continueAfterResult,
  resolveOffseasonDestiny,
  acceptOffer,
  stayWithTeam,
  retireCareer,
  returnToMenu,
} = useCareerSimulatorContext();

const hoveredTeamId = ref<string | null>(null);

const phase = computed(() => state.value.phase);
const showRankings = computed(() => phase.value !== "onboarding");

const goBack = () => {
  const index = ONBOARDING_STEPS.indexOf(state.value.onboardingStep);
  const previous = ONBOARDING_STEPS[index - 1];

  if (previous) {
    setOnboardingStep(previous);
  } else {
    returnToMenu();
  }
};

// WARNING: both rankings sit beside the game, or below it on mobile, so they mount after the next paint to keep the tap that reveals them responsive.
const rankingsReady = ref(false);

const mountRankingsAfterPaint = () => {
  rankingsReady.value = false;

  requestAnimationFrame(() => {
    setTimeout(() => {
      rankingsReady.value = showRankings.value;
    }, 0);
  });
};

onMounted(mountRankingsAfterPaint);

watch(showRankings, mountRankingsAfterPaint);
</script>

<template>
  <div class="flex flex-col gap-4 md:grid md:grid-cols-12 md:items-start md:gap-4">
    <HubColumn v-if="showRankings" variant="main" class="order-2 md:order-1 md:col-span-3">
      <CareerWorldRankings
        v-if="rankingsReady"
        kind="teams"
        :teams="worldRankings.teams"
        v-model:hovered-team-id="hoveredTeamId"
      />
    </HubColumn>

    <HubColumn
      variant="main"
      :class="showRankings ? 'order-1 md:order-2 md:col-span-6' : 'md:col-span-6 md:col-start-4'"
    >
      <div class="flex flex-col gap-4">
        <div v-if="!showRankings" class="flex h-row-header items-center">
          <SButton variant="tertiary" size="sm" icon="i-lucide-chevron-left" @click="goBack">
            {{ $t("page.game.career.onboarding.back") }}
          </SButton>
        </div>

        <HubCrossCard v-else class="h-row-header">
          <div class="flex h-full w-full items-center justify-between gap-2 px-4">
            <p class="flex min-w-0 gap-3 text-sm font-medium">
              <span class="truncate">{{ state.playerName || $t("page.game.career.title") }}</span>
              <span class="truncate text-muted">{{ currentTeamName }}</span>
            </p>
            <SButton variant="tertiary" danger size="sm" @click="emit('abandon')">
              {{ $t("page.game.career.actions.abandon") }}
            </SButton>
          </div>
        </HubCrossCard>

        <div>
          <div v-if="showCareerStats(phase)" class="mb-6">
            <CareerStatsBar :stats="state.stats" :age="playerAge" />
          </div>

          <CareerOnboarding
            v-if="phase === 'onboarding'"
            :step="state.onboardingStep"
            :player-name="state.playerName"
            :region="state.region"
            :country="state.country"
            :role="state.role"
            :background="state.background"
            @update:player-name="setPlayerName"
            @update:step="setOnboardingStep"
            @select-region="setRegion"
            @select-country="setCountry"
            @select-role="setRole"
            @select-background="setBackground"
            @complete="completeOnboarding"
          />

          <CareerSeasonIntro
            v-else-if="phase === 'season_intro'"
            :season="state.currentSeason"
            :age="playerAge"
            :team-name="currentTeamName"
            :team-rank="currentTeamRank"
            @begin="startSeason"
          />

          <CareerEventCard
            v-else-if="phase === 'event' && currentEvent"
            :event="currentEvent"
            :stage="state.currentStage"
            :decision-index="state.eventsResolvedForStage + 1"
            :decision-count="state.eventsQueuedForStage"
            @choose="resolveEventChoice"
          />

          <CareerEventOutcome
            v-else-if="phase === 'event_result' && state.lastEventOutcome"
            :outcome="state.lastEventOutcome"
            @continue="continueAfterEventOutcome"
          />

          <CareerStageResult
            v-else-if="phase === 'stage_result'"
            :stage="state.currentStage"
            :split="lastSplit"
            :worlds-placement="state.currentWorlds"
            :season-points="seasonPoints"
            :qualified-for-worlds="qualifiedForWorlds"
            :region="currentTeamRegion"
            @continue="continueAfterResult"
          />

          <CareerOffseasonOffer
            v-else-if="phase === 'offseason'"
            :offers="offseasonOffers"
            :current-team-id="state.currentTeamId"
            :current-team-name="currentTeamName"
            :current-team-rank="currentTeamRank"
            :renewal-offered="state.renewalOffered"
            :is-last-chance-offer="state.isLastChanceOffer"
            :can-retire="canRetire"
            :destiny-prompt-pending="destinyPromptPending"
            v-model:hovered-team-id="hoveredTeamId"
            @accept="acceptOffer"
            @stay="stayWithTeam"
            @retire="retireCareer"
            @destiny="resolveOffseasonDestiny"
          />

          <CareerEnd
            v-else-if="phase === 'career_end' && state.result"
            :result="state.result"
            @share="emit('share')"
            @play-again="emit('playAgain')"
          />

          <template v-else-if="phase === 'menu'" />

          <p v-else class="text-sm text-muted">
            {{ $t("page.game.career.share.notFound") }}
          </p>
        </div>
      </div>
    </HubColumn>

    <HubColumn v-if="showRankings" variant="rail" class="order-3 md:col-span-3">
      <CareerWorldRankings
        v-if="rankingsReady"
        kind="players"
        :players="worldRankings.players"
        v-model:hovered-team-id="hoveredTeamId"
      />
    </HubColumn>
  </div>
</template>
