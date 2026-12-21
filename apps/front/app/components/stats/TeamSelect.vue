<script lang="ts" setup>
import type { Team } from "@sarpbc/types";
import { refDebounced } from "@vueuse/core";

const { slug, name, label, allLabel } = defineProps<{
  slug: string | null;
  name: string | null;
  label: string;
  allLabel: string;
}>();

const emit = defineEmits<{ select: [slug: string | null] }>();

const { t } = useI18n();

const ALL = "all";
const SEARCH_LIMIT = 8;

const toOption = (team: Pick<Team, "name" | "slug">) => ({ label: team.name, value: team.slug });

const selected = computed(() => (slug === null ? null : toOption({ name: name ?? slug, slug })));

const searchTerm = ref("");

const query = refDebounced(
  computed(() => {
    const term = searchTerm.value.trim();

    return term === selected.value?.label ? "" : term;
  }),
  200,
);

const { data: results, status } = useLazyAsyncData(
  () => `stats-team-search-${query.value}`,
  async () => {
    if (!query.value) {
      return [];
    }

    const { teams } = await getAllTeams({ limit: SEARCH_LIMIT, search: query.value });

    return teams;
  },
  { default: () => [], server: false },
);

const items = computed(() => {
  if (query.value) {
    return (results.value ?? []).map((candidate) => toOption(candidate));
  }

  return selected.value === null ? [] : [{ label: allLabel, value: ALL }, selected.value];
});

const select = (value: string | null) => {
  if (value !== null) {
    emit("select", value === ALL ? null : value);
  }
};
</script>

<template>
  <SFormField :label="label" class="min-w-0">
    <SCombobox
      v-model:search-term="searchTerm"
      :model-value="selected?.value ?? null"
      :items="items"
      remote
      :loading="query !== '' && status === 'pending'"
      :placeholder="allLabel"
      class="w-full"
      @update:model-value="select"
    >
      <template #empty>
        {{ query ? t("components.input.noResult") : t("common.statsTeam.searchHint") }}
      </template>
    </SCombobox>
  </SFormField>
</template>
