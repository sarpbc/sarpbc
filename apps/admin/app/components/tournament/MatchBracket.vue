<script lang="ts" setup>
import { BRACKET_SLOTS } from "@sarpbc/types";
import type {
  BracketLinkType,
  TournamentDetailMatch,
  TournamentDetailParticipant,
} from "@sarpbc/types";
import { participantName } from "@sarpbc/utils";

interface SideRow {
  participantId: string;
  previousMatchId: string;
  type: BracketLinkType;
}

const NONE = "none";

const {
  match,
  label,
  participants,
  stageMatches,
  synced = false,
} = defineProps<{
  match: TournamentDetailMatch;
  label: string;
  participants: TournamentDetailParticipant[];
  stageMatches: TournamentDetailMatch[];
  synced?: boolean;
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ saved: [] }>();

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const sides = ref<SideRow[]>([]);
const correctionSource = ref("");
const saving = ref(false);

const reset = () => {
  sides.value = BRACKET_SLOTS.map((slot) => {
    const link = match.previousMatches.find((candidate) => candidate.slot === slot);

    return {
      participantId: match.sides[slot] ?? NONE,
      previousMatchId: link?.previousMatch ?? NONE,
      type: link?.type ?? "winner",
    };
  });
  correctionSource.value = "";
};

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      reset();
    }
  },
  { immediate: true },
);

const participantItems = computed(() => [
  { label: t("page.tournaments.bracket.tbd"), value: NONE },
  ...participants.map((participant) => ({
    label: participantName(participant),
    value: participant.id,
  })),
]);

const sideLabel = (candidate: TournamentDetailMatch, participantId: string | null) => {
  const participant = candidate.participants.find(({ id }) => id === participantId);

  return participant ? participantName(participant) : t("page.tournaments.bracket.tbd");
};

const stageMatchLabel = (candidate: TournamentDetailMatch) => {
  const [first, second] = candidate.sides;

  return `${candidate.name} · ${sideLabel(candidate, first)} vs ${sideLabel(candidate, second)}`;
};

const matchItems = computed(() => [
  { label: t("page.tournaments.bracket.noFeeder"), value: NONE },
  ...stageMatches
    .filter((candidate) => candidate.id !== match.id)
    .map((candidate) => ({ label: stageMatchLabel(candidate), value: candidate.id })),
]);

const typeItems = computed(() => [
  { label: t("page.tournaments.bracket.types.winner"), value: "winner" },
  { label: t("page.tournaments.bracket.types.loser"), value: "loser" },
]);

const chosen = (values: string[]) => values.filter((value) => value !== NONE);

const repeated = (values: string[]) => new Set(chosen(values)).size !== chosen(values).length;

const sameParticipant = computed(() => repeated(sides.value.map((side) => side.participantId)));
const sameFeeder = computed(() => repeated(sides.value.map((side) => side.previousMatchId)));

const sideError = (index: number) => {
  if (index !== 1) {
    return null;
  }

  if (sameParticipant.value) {
    return t("page.tournaments.bracket.sameParticipant");
  }

  return sameFeeder.value ? t("page.tournaments.bracket.sameFeeder") : null;
};

const canSave = computed(
  () => !sameParticipant.value && !sameFeeder.value && !sourceUrlError(correctionSource.value),
);

const save = async () => {
  saving.value = true;

  try {
    await setMatchBracket(match.id, {
      participantIds: sides.value.map(({ participantId }) =>
        participantId === NONE ? null : participantId,
      ),
      previousMatches: BRACKET_SLOTS.flatMap((slot) => {
        const side = sides.value[slot];

        return side === undefined || side.previousMatchId === NONE
          ? []
          : [{ previousMatchId: side.previousMatchId, slot, type: side.type }];
      }),
      sourceUrl: synced ? (normalizeSourceUrl(correctionSource.value) ?? undefined) : undefined,
    });
    toast.add({ color: "success", title: t("page.tournaments.bracket.saved") });
    open.value = false;
    emit("saved");
  } catch (error) {
    reportError(error, t("page.tournaments.bracket.saveError"));
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <SModal
    v-model:open="open"
    :title="t('page.tournaments.bracket.title', { match: label })"
    :description="t('page.tournaments.bracket.description')"
    size="lg"
  >
    <template #body>
      <div class="grid gap-3 sm:grid-cols-2">
        <fieldset
          v-for="(side, index) in sides"
          :key="index"
          class="flex flex-col gap-2 border border-default p-3"
        >
          <legend class="px-1 text-sm font-medium text-highlighted">
            {{ t("page.tournaments.bracket.side", { number: index + 1 }) }}
          </legend>
          <SFormField :label="t('page.tournaments.bracket.participant')" :error="sideError(index)">
            <SSelect v-model="side.participantId" :items="participantItems" class="w-full" />
          </SFormField>
          <SFormField :label="t('page.tournaments.bracket.previousMatch')">
            <SSelect v-model="side.previousMatchId" :items="matchItems" class="w-full" />
          </SFormField>
          <SFormField :label="t('page.tournaments.bracket.type')">
            <SSelect
              v-model="side.type"
              :items="typeItems"
              :disabled="side.previousMatchId === NONE"
              class="w-full"
            />
          </SFormField>
        </fieldset>
        <SourceCorrectionField
          v-if="synced"
          v-model="correctionSource"
          :current="match.sourceUrl"
          :disabled="saving"
          class="sm:col-span-2"
        />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-row justify-end gap-2">
        <SButton
          variant="tertiary"
          :label="t('page.tournaments.bracket.cancel')"
          @click="open = false"
        />
        <SButton
          :label="t('page.tournaments.bracket.save')"
          :loading="saving"
          :disabled="!canSave"
          @click="save"
        />
      </div>
    </template>
  </SModal>
</template>
