<script lang="ts" setup>
import { TOURNAMENT_FORMATS } from "@sarpbc/types";
import type { League, ManualEvent, Team, TournamentDetail } from "@sarpbc/types";
import { toSlug } from "@sarpbc/utils";
import type { ManualTournamentFormState } from "~/composables/use-manual-tournament-form";

const NEW_EVENT = "new";

const { modelValue, events, original, leagues, teams, slugAuto, synced } = defineProps<{
  modelValue: ManualTournamentFormState;
  original: TournamentDetail | null;
  synced?: boolean;
  events: ManualEvent[];
  eventsPending?: boolean;
  leagues: League[];
  teams: Team[];
  teamsPending?: boolean;
  slugAuto?: boolean;
  imageDisabled?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [ManualTournamentFormState];
  "update:slugAuto": [boolean];
  "update:uploading": [boolean];
}>();

const { t } = useI18n();

const state = computed({
  get: () => modelValue,
  set: (value) => emit("update:modelValue", value),
});

const updateField = <K extends keyof ManualTournamentFormState>(
  key: K,
  value: ManualTournamentFormState[K],
) => {
  emit("update:modelValue", { ...modelValue, [key]: value });
};

const imageUrl = computed({
  get: () => modelValue.imageUrl,
  set: (value: string) => updateField("imageUrl", value),
});

const eventOptions = computed(() => {
  const options = events.map((event) => ({ label: event.name, value: event.id }));
  const current = original?.event;

  if (current && !options.some((option) => option.value === current.id)) {
    options.unshift({ label: current.name, value: current.id });
  }

  return original
    ? options
    : [{ label: t("page.tournaments.form.newEvent"), value: NEW_EVENT }, ...options];
});

const eventId = computed({
  get: () => modelValue.eventId || NEW_EVENT,
  set: (value: string) => updateField("eventId", value === NEW_EVENT ? "" : value),
});

const sharesEvent = computed(() => {
  if (!original) {
    return false;
  }

  const event = events.find((candidate) => candidate.id === original.event.id);

  return !event || event.stages.length !== 1 || event.name !== original.name;
});

const showsSlug = computed(
  () => !synced && editsEventSlug(modelValue, original) && !sharesEvent.value,
);

const movesEvent = computed(() => !!original && modelValue.eventId !== original.event.id);

const eventHelp = computed(() => {
  if (movesEvent.value) {
    return t("page.tournaments.form.eventMoveHelp");
  }

  if (sharesEvent.value) {
    return t("page.tournaments.form.eventSharedHelp");
  }

  return t("page.tournaments.form.eventHelp");
});

const leagueItems = computed(() => leagueOptions(leagues, t("page.tournaments.source.pandascore")));

const formatItems = TOURNAMENT_FORMATS.map((format) => ({ label: format, value: format }));

const teamSearch = ref("");

const filteredTeams = computed(() => {
  const query = teamSearch.value.trim().toLowerCase();

  if (!query) {
    return teams;
  }

  return teams.filter((team) => team.name.toLowerCase().includes(query));
});

// WARNING: emit once: modelValue stays stale until the parent re-renders, so a second emit would drop the name.
const onNameInput = (value: string) => {
  emit("update:modelValue", {
    ...modelValue,
    name: value,
    slug: slugAuto ? toSlug(value) : modelValue.slug,
  });
};

const onSlugInput = (value: string) => {
  emit("update:slugAuto", false);
  updateField("slug", value);
};

const toggleTeam = (teamId: string, checked: boolean) => {
  const next = new Set(state.value.teamIds);

  if (checked) {
    next.add(teamId);
  } else {
    next.delete(teamId);
  }

  updateField("teamIds", [...next]);
};

const isTeamSelected = (teamId: string) => state.value.teamIds.includes(teamId);
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <SFormField :label="$t('page.tournaments.form.name')" required>
      <SInput
        :model-value="state.name"
        class="w-full"
        autocomplete="off"
        @update:model-value="onNameInput"
      />
    </SFormField>

    <SFormField v-if="!synced" :label="$t('page.tournaments.form.event')" :help="eventHelp">
      <SCombobox v-model="eventId" :items="eventOptions" :loading="eventsPending" class="w-full" />
    </SFormField>

    <SFormField
      v-if="showsSlug"
      :label="$t('page.tournaments.form.slug')"
      :hint="$t('page.tournaments.form.slugHint')"
    >
      <SInput
        :model-value="state.slug"
        class="w-full"
        spellcheck="false"
        autocomplete="off"
        :placeholder="$t('page.tournaments.form.slugPlaceholder')"
        @update:model-value="onSlugInput"
      />
    </SFormField>

    <div class="grid gap-4 sm:grid-cols-2">
      <SFormField :label="$t('page.tournaments.form.tier')">
        <SInput
          :model-value="state.tier"
          class="w-full"
          :placeholder="$t('page.tournaments.form.tierPlaceholder')"
          @update:model-value="updateField('tier', $event)"
        />
      </SFormField>

      <SFormField :label="$t('page.tournaments.form.league')">
        <SSelect
          :model-value="state.leagueId || undefined"
          :items="leagueItems"
          class="w-full"
          :placeholder="$t('page.tournaments.form.leaguePlaceholder')"
          @update:model-value="updateField('leagueId', String($event ?? ''))"
        />
      </SFormField>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <SFormField :label="$t('page.tournaments.form.beginAt')">
        <SInput
          :model-value="state.beginAt"
          type="date"
          class="w-full"
          @update:model-value="updateField('beginAt', $event)"
        />
      </SFormField>

      <SFormField
        :label="$t('page.tournaments.form.endAt')"
        :help="synced ? $t('page.tournaments.form.endAtSyncedHelp') : undefined"
      >
        <SInput
          :model-value="state.endAt"
          type="date"
          class="w-full"
          @update:model-value="updateField('endAt', $event)"
        />
      </SFormField>
    </div>

    <TournamentImageField
      v-model="imageUrl"
      :disabled="imageDisabled"
      @update:uploading="emit('update:uploading', $event)"
    />

    <template v-if="!synced">
      <SFormField
        :label="$t('page.tournaments.form.format')"
        :help="$t('page.tournaments.form.formatHelp')"
      >
        <SSelect
          :model-value="state.format"
          :items="formatItems"
          class="w-full sm:w-40"
          @update:model-value="updateField('format', $event)"
        />
      </SFormField>

      <SFormField :help="$t('page.tournaments.form.hasBracketHelp')">
        <SSwitch
          :model-value="state.hasBracket"
          :label="$t('page.tournaments.form.hasBracket')"
          @update:model-value="updateField('hasBracket', $event)"
        />
      </SFormField>

      <SFormField
        v-if="state.format !== '3v3'"
        :label="$t('page.tournaments.form.players')"
        :help="$t('page.tournaments.form.playersHelp')"
      >
        <TournamentPlayerParticipants
          :model-value="state.playerParticipants"
          :format="state.format"
          @update:model-value="updateField('playerParticipants', $event)"
        />
      </SFormField>

      <SFormField v-if="state.format !== '1v1'" :label="$t('page.tournaments.form.teams')">
        <div class="flex flex-col gap-3 border border-default p-4">
          <SInput
            v-model="teamSearch"
            class="w-full"
            :placeholder="$t('page.tournaments.form.teamsSearch')"
            autocomplete="off"
          />

          <p v-if="teamsPending" class="text-sm text-muted">
            {{ $t("page.tournaments.form.teamsLoading") }}
          </p>

          <SScrollArea v-else class="max-h-56">
            <div class="space-y-2">
              <label
                v-for="team in filteredTeams"
                :key="team.id"
                class="flex items-center gap-2 text-sm"
              >
                <SCheckbox
                  :model-value="isTeamSelected(team.id)"
                  @update:model-value="toggleTeam(team.id, Boolean($event))"
                />
                <span>{{ team.name }}</span>
              </label>

              <p v-if="filteredTeams.length === 0" class="text-sm text-muted">
                {{ $t("page.tournaments.form.teamsEmpty") }}
              </p>
            </div>
          </SScrollArea>
        </div>
      </SFormField>
    </template>

    <slot />
  </div>
</template>
