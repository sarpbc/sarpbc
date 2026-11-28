<script lang="ts" setup>
import { PLAYER_AWARD_TYPES } from "@sarpbc/types";
import type { PlayerAwardType, TournamentAwardListItem } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const { tournamentId, participants } = defineProps<{
  tournamentId: string;
  participants: {
    id: string;
    team: { name: string } | null;
    players?: { id: string; name: string }[];
  }[];
}>();

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const assigning = ref(false);
const removingAwardId = ref<string | null>(null);
const selectedPlayerId = ref<string>();
const selectedAwardType = ref<PlayerAwardType>();
const newSourceUrl = ref("");
const sourceAward = ref<TournamentAwardListItem | null>(null);
const sourceOpen = ref(false);

const {
  data: awards,
  error,
  refresh: refreshAwards,
} = useLazyAsyncData(
  () => `admin-tournament-${tournamentId}-awards`,
  () => getTournamentAwards(tournamentId),
  { server: false, watch: [() => tournamentId] },
);

const assignedTypes = computed(() => new Set((awards.value ?? []).map((award) => award.awardType)));

const availableAwardTypeOptions = computed(() =>
  PLAYER_AWARD_TYPES.filter((type) => !assignedTypes.value.has(type)).map((type) => ({
    label: t(`page.tournaments.awards.types.${type}`),
    value: type,
  })),
);

const rosterOptions = computed(() => {
  const options: {
    value: string;
    label: string;
    participantId: string;
    playerId: string;
    playerName: string;
  }[] = [];

  for (const participant of participants) {
    for (const player of participant.players ?? []) {
      options.push({
        label: participant.team ? `${player.name} (${participant.team.name})` : player.name,
        participantId: participant.id,
        playerId: player.id,
        playerName: player.name,
        value: player.id,
      });
    }
  }

  return options.toSorted((a, b) => a.label.localeCompare(b.label));
});

const selectedEntry = computed(() =>
  rosterOptions.value.find((option) => option.value === selectedPlayerId.value),
);

watch(
  availableAwardTypeOptions,
  (options) => {
    if (options.length === 0) {
      selectedAwardType.value = undefined;

      return;
    }

    if (
      !selectedAwardType.value ||
      !options.some((option) => option.value === selectedAwardType.value)
    ) {
      selectedAwardType.value = options[0]?.value;
    }
  },
  { immediate: true },
);

const handleAssignAward = async () => {
  const entry = selectedEntry.value;
  const awardType = selectedAwardType.value;

  if (!entry || !awardType) {
    return;
  }

  assigning.value = true;

  try {
    await createTournamentAward(tournamentId, {
      awardType,
      participantId: entry.participantId,
      playerId: entry.playerId,
      sourceUrl: normalizeSourceUrl(newSourceUrl.value),
    });
    toast.add({
      color: "success",
      title: t("page.tournaments.awards.assigned", {
        name: entry.playerName,
        type: t(`page.tournaments.awards.types.${awardType}`),
      }),
    });
    selectedPlayerId.value = undefined;
    newSourceUrl.value = "";
    await refreshAwards();
  } catch (assignError) {
    reportError(assignError);
  } finally {
    assigning.value = false;
  }
};

const handleRemoveAward = async (award: TournamentAwardListItem) => {
  removingAwardId.value = award.id;

  try {
    await deleteTournamentAward(tournamentId, award.id);
    toast.add({
      color: "success",
      title: t("page.tournaments.awards.removed", {
        type: t(`page.tournaments.awards.types.${award.awardType}`),
      }),
    });
    await refreshAwards();
  } catch (removeError) {
    reportError(removeError);
  } finally {
    removingAwardId.value = null;
  }
};

const openSource = (award: TournamentAwardListItem) => {
  sourceAward.value = award;
  sourceOpen.value = true;
};

const saveAwardSource = (award: TournamentAwardListItem) => (sourceUrl: string | null) =>
  setTournamentAwardSource(award.id, sourceUrl);

defineExpose({ refreshAwards });
</script>

<template>
  <section class="flex flex-col gap-3 border border-default p-4">
    <div class="flex flex-col gap-1">
      <h2 class="text-lg font-semibold">{{ $t("page.tournaments.awards.title") }}</h2>
      <p class="text-sm text-muted">{{ $t("page.tournaments.awards.hint") }}</p>
    </div>

    <SErrorState
      v-if="error"
      :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
      @retry="refreshAwards()"
    />

    <div
      v-for="award in awards ?? []"
      :key="award.id"
      class="flex flex-row items-center justify-between gap-4 border border-default p-3"
    >
      <div class="min-w-0">
        <p class="font-medium">
          {{ $t(`page.tournaments.awards.types.${award.awardType}`) }}:
          {{ award.player.name }}
        </p>
        <p v-if="award.participant.team?.name" class="text-sm text-muted">
          {{ award.participant.team.name }}
        </p>
        <SourceLink :url="award.sourceUrl" />
      </div>
      <div class="flex shrink-0 flex-row gap-1">
        <SButton
          variant="secondary"
          size="sm"
          icon="i-fluent-link-24-regular"
          :label="$t('source.action')"
          @click="openSource(award)"
        />
        <SButton
          variant="secondary"
          danger
          size="sm"
          :loading="removingAwardId === award.id"
          :label="$t('page.tournaments.awards.remove')"
          @click="handleRemoveAward(award)"
        />
      </div>
    </div>

    <div
      v-if="availableAwardTypeOptions.length > 0 && rosterOptions.length > 0"
      class="flex flex-col gap-2 sm:flex-row sm:items-end"
    >
      <SFormField :label="$t('page.tournaments.awards.awardType')" class="min-w-0 sm:w-48">
        <SSelect v-model="selectedAwardType" :items="availableAwardTypeOptions" />
      </SFormField>
      <SFormField :label="$t('page.tournaments.awards.selectPlayer')" class="min-w-0 flex-1">
        <SSelect
          v-model="selectedPlayerId"
          :items="rosterOptions"
          :placeholder="$t('page.tournaments.awards.selectPlayer')"
        />
      </SFormField>
      <SFormField
        :label="$t('common.sourceUrl')"
        :error="sourceUrlError(newSourceUrl)"
        class="min-w-0 flex-1"
      >
        <SInput v-model="newSourceUrl" type="url" autocomplete="off" class="w-full" />
      </SFormField>
      <SButton
        :loading="assigning"
        :disabled="!selectedPlayerId || !selectedAwardType || !!sourceUrlError(newSourceUrl)"
        :label="$t('page.tournaments.awards.assignAction')"
        @click="handleAssignAward"
      />
    </div>

    <p v-else-if="rosterOptions.length === 0" class="text-sm text-muted">
      {{ $t("page.tournaments.awards.noRoster") }}
    </p>

    <p v-else-if="availableAwardTypeOptions.length === 0" class="text-sm text-muted">
      {{ $t("page.tournaments.awards.allAssigned") }}
    </p>

    <SourceDialog
      v-if="sourceAward"
      :key="sourceAward.id"
      v-model:open="sourceOpen"
      :name="
        $t('page.tournaments.awards.sourceName', {
          name: sourceAward.player.name,
          type: $t(`page.tournaments.awards.types.${sourceAward.awardType}`),
        })
      "
      :save="saveAwardSource(sourceAward)"
      :source-url="sourceAward.sourceUrl"
      @saved="refreshAwards()"
    />
  </section>
</template>
