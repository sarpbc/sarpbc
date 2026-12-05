<script lang="ts" setup>
import type { Player, Team, TournamentEventSummary } from "@sarpbc/types";
import { onKeyStroke, useTimeoutFn } from "@vueuse/core";

const { block = false } = defineProps<{
  block?: boolean;
}>();

const { t } = useI18n();

const inputRef = useTemplateRef("inputRef");

const open = ref(false);
const search = ref("");
const searching = ref(false);

const teamList = ref<Team[]>([]);
const teamQuery = ref("");
const playerList = ref<Player[]>([]);
const eventList = ref<TournamentEventSummary[]>([]);

const DEBOUNCE_MS = 150;

let latestRequest = 0;

const refreshSearch = async () => {
  latestRequest += 1;
  const request = latestRequest;
  const query = search.value;
  const { events, teams, players } = await searchSite({ query });

  if (request !== latestRequest) {
    return;
  }

  teamList.value = teams;
  teamQuery.value = query;
  playerList.value = players;
  eventList.value = events;
  searching.value = false;
};

const pendingSearch = useTimeoutFn(refreshSearch, DEBOUNCE_MS, { immediate: false });

const resetResults = () => {
  pendingSearch.stop();
  latestRequest += 1;
  searching.value = false;
  teamList.value = [];
  playerList.value = [];
  eventList.value = [];
};

const hasResults = computed(
  () => teamList.value.length > 0 || playerList.value.length > 0 || eventList.value.length > 0,
);

const handleFocus = () => {
  open.value = hasResults.value || search.value.length > 0;
};

const updateSearch = (value: string | null) => {
  search.value = value ?? "";

  if (search.value.length === 0) {
    resetResults();
  } else {
    searching.value = true;
    pendingSearch.start();
  }

  handleFocus();
};

const handleBlur = () => {
  open.value = false;
};

const handleMouseDown = (event: MouseEvent) => {
  event.preventDefault();
};

onKeyStroke("/", (event) => {
  if (block || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) {
    return;
  }

  event.preventDefault();
  inputRef.value?.focus();
});

const handleLinkClick = (event: MouseEvent) => {
  if (event.target instanceof Element && event.target.closest("a")) {
    search.value = "";
    resetResults();
    open.value = false;
    inputRef.value?.blur();
  }
};
</script>

<template>
  <SPopover v-model:open="open" :dismissible="false">
    <template #anchor>
      <InputSearch
        ref="inputRef"
        :search="search"
        :shortcut="block ? null : '/'"
        :class="block ? 'w-full' : 'md:w-48 lg:w-64'"
        @update:search="updateSearch"
        @focus="handleFocus"
        @blur="handleBlur"
      />
    </template>
    <template #content>
      <div
        class="flex flex-col gap-3 p-1.5"
        :class="block ? 'w-(--reka-popper-anchor-width)' : 'w-48 lg:w-64'"
        @mousedown="handleMouseDown"
        @click="handleLinkClick"
      >
        <PlayerList :players="playerList" :title="t('general.players')" />

        <TeamList :teams="teamList" :title="t('general.teams')" :query="teamQuery" />

        <TournamentEventList :events="eventList" :title="t('general.tournaments')" />

        <div
          v-if="search.length > 0 && !hasResults"
          class="text-muted text-sm text-center py-4"
          :role="searching ? 'status' : undefined"
        >
          {{ searching ? t("components.input.searching") : t("components.input.noResult") }}
        </div>
      </div>
    </template>
  </SPopover>
</template>
