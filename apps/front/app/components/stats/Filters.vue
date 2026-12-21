<script lang="ts" setup>
import { STATS_FIRST_YEAR } from "@sarpbc/types";
import type { StatsFilter } from "@sarpbc/types";

const {
  period,
  venue,
  menu,
  filter,
  customDates,
  teamFilter = false,
} = defineProps<{
  period: StatsControl;
  venue: StatsControl;
  menu: readonly StatsMenuControl[];
  filter: StatsFilter;
  customDates: boolean;
  teamFilter?: boolean;
}>();

const emit = defineEmits<{ change: [query: StatsQuery] }>();

const { t } = useI18n();

const firstDay = `${STATS_FIRST_YEAR}-01-01`;

const teamSlug = computed(() => (teamFilter ? filter.team : null));
const teamName = useStatsTeamName(teamSlug);
const opponentName = useStatsTeamName(() => filter.opponent);

const activeFilters = computed(() => {
  const active: { id: keyof StatsQuery; label: string | null }[] = menu
    .filter((control) => control.active !== null)
    .map((control) => ({ id: control.id, label: control.active }));

  if (teamSlug.value !== null) {
    active.push({ id: "team", label: teamName.value });
  }

  if (filter.opponent !== null) {
    active.push({
      id: "opponent",
      label:
        opponentName.value === null
          ? null
          : t("common.statsTeam.opponentActive", { team: opponentName.value }),
    });
  }

  return active;
});

const filterMenu = useTemplateRef("filterMenu");

const clear = (id: keyof StatsQuery) => {
  filterMenu.value?.focus();
  emit("change", { [id]: undefined });
};

const reset = () => {
  emit("change", Object.fromEntries(activeFilters.value.map(({ id }) => [id, undefined])));
};

const changeDay = (field: "since" | "until", event: Event) => {
  if (!(event.target instanceof HTMLInputElement)) {
    return;
  }

  const { value } = event.target;

  // WARNING: typing a year commits each digit (0002, 0020…), so a day before the game came out is not a choice yet.
  if (value === "" || value >= firstDay) {
    emit("change", { [field]: value || undefined });
  }
};
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 px-2">
    <SSelect
      :model-value="period.selected"
      :items="period.options"
      :aria-label="period.label"
      @update:model-value="period.choose(String($event))"
    />
    <div v-if="customDates" class="flex items-center gap-2 max-sm:order-1 max-sm:w-full">
      <SInput
        type="date"
        :model-value="filter.since ?? ''"
        :min="firstDay"
        :max="filter.until ?? undefined"
        :aria-label="t('common.statsDates.from')"
        class="max-sm:flex-1"
        @change="changeDay('since', $event)"
      />
      <span class="text-sm text-muted" aria-hidden="true">–</span>
      <SInput
        type="date"
        :model-value="filter.until ?? ''"
        :min="filter.since ?? firstDay"
        :aria-label="t('common.statsDates.to')"
        class="max-sm:flex-1"
        @change="changeDay('until', $event)"
      />
    </div>
    <SRadioGroup
      :model-value="venue.selected"
      :items="venue.options"
      orientation="horizontal"
      :aria-label="venue.label"
      @update:model-value="$event !== null && venue.choose($event)"
    />

    <StatsFilterMenu ref="filterMenu" :count="activeFilters.length">
      <div class="grid gap-x-2 gap-y-3 sm:grid-cols-2">
        <SFormField
          v-for="control in menu"
          :key="control.id"
          :label="control.label"
          class="min-w-0"
        >
          <SSelect
            :model-value="control.selected"
            :items="control.options"
            class="w-full"
            @update:model-value="control.choose(String($event))"
          />
        </SFormField>
        <StatsTeamSelect
          v-if="teamFilter"
          :slug="filter.team"
          :name="teamName"
          :label="t('common.statsTeam.team')"
          :all-label="t('common.statsTeam.anyTeam')"
          @select="emit('change', { team: $event ?? undefined })"
        />
        <StatsTeamSelect
          :slug="filter.opponent"
          :name="opponentName"
          :label="t('common.statsTeam.opponent')"
          :all-label="t('common.statsTeam.anyOpponent')"
          @select="emit('change', { opponent: $event ?? undefined })"
        />
        <SButton
          variant="tertiary"
          :label="t('common.statsFilters.reset')"
          :disabled="activeFilters.length === 0"
          class="col-span-full justify-self-end"
          @click="reset"
        />
      </div>
    </StatsFilterMenu>

    <ul
      v-if="activeFilters.length > 0"
      class="flex gap-2 max-sm:order-1 max-sm:w-full max-sm:overflow-x-auto sm:contents"
    >
      <template v-for="{ id, label } in activeFilters" :key="id">
        <li v-if="label !== null" class="shrink-0">
          <SButton
            variant="tertiary"
            selected
            trailing-icon="i-lucide-x"
            :label="label"
            :aria-label="t('common.statsFilters.remove', { filter: label })"
            @click="clear(id)"
          />
        </li>
      </template>
    </ul>
  </div>
</template>
