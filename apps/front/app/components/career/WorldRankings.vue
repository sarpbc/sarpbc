<script lang="ts" setup>
import { Tooltip } from "@sarpbc/design";
import { useMediaQuery } from "@vueuse/core";
import type { FunctionalComponent } from "vue";
import type { RankedPlayer, RankedTeam } from "~/utils/career/simulation";

const canHover = useMediaQuery("(hover: hover)");

// WARNING: a tap never opens a tooltip, so touch screens skip one tooltip tree per row on each rankings update.
const RankingHint: FunctionalComponent<{ text: string }> = (props, { slots }) =>
  canHover.value ? h(Tooltip, props, slots) : slots.default?.();

type RankingKind = "teams" | "players";

type PlayerListItem = { type: "player"; entry: RankedPlayer } | { type: "divider" };

const {
  kind,
  teams = null,
  players = null,
  hoveredTeamId,
} = defineProps<{
  kind: RankingKind;
  teams?: RankedTeam[] | null;
  players?: RankedPlayer[] | null;
  hoveredTeamId: string | null;
}>();

const emit = defineEmits<{
  "update:hoveredTeamId": [teamId: string | null];
}>();

const { t } = useI18n();

const topTeams = computed(() => (teams ?? []).slice(0, 16));
const topPlayers = computed(() => (players ?? []).slice(0, 20));

const playerKey = (player: RankedPlayer) => `${player.name}-${player.teamName}`;

const playerListKey = (item: PlayerListItem) => {
  switch (item.type) {
    case "divider": {
      return "roster-divider";
    }

    case "player": {
      return playerKey(item.entry);
    }

    default: {
      const _exhaustive: never = item;

      return _exhaustive;
    }
  }
};

const topPlayerKeys = computed(() => {
  const keys = new Set<string>();

  for (const player of topPlayers.value) {
    keys.add(playerKey(player));
  }

  return keys;
});

const setHoveredTeam = (teamId: string | null) => {
  emit("update:hoveredTeamId", teamId);
};

const onRowLeave = (event: MouseEvent, teamId: string) => {
  const { currentTarget: current, relatedTarget: next } = event;

  if (current instanceof Node && next instanceof Node && current.contains(next)) {
    return;
  }

  if (hoveredTeamId === teamId) {
    emit("update:hoveredTeamId", null);
  }
};

const highlightedRosterExtras = computed(() => {
  const teamId = hoveredTeamId;

  if (!teamId) {
    return [];
  }

  return (players ?? [])
    .filter((player) => player.teamId === teamId && !topPlayerKeys.value.has(playerKey(player)))
    .toSorted((a, b) => a.rank - b.rank);
});

const userEntry = computed(() => players?.find((player) => player.isUser) ?? null);

const userExtra = computed(() => {
  const user = userEntry.value;

  if (!user) {
    return null;
  }

  const key = playerKey(user);

  if (topPlayerKeys.value.has(key)) {
    return null;
  }

  if (highlightedRosterExtras.value.some((player) => playerKey(player) === key)) {
    return null;
  }

  return user;
});

const playerFooterItems = computed(() => {
  const items: PlayerListItem[] = [];

  if (highlightedRosterExtras.value.length > 0) {
    items.push({ type: "divider" });

    for (const entry of highlightedRosterExtras.value) {
      items.push({ entry, type: "player" });
    }
  }

  if (userExtra.value) {
    items.push({ entry: userExtra.value, type: "player" });
  }

  return items;
});

const playerTeamEntry = computed(() => teams?.find((team) => team.isPlayerTeam) ?? null);

const playerTeamFooter = computed(() => {
  if (!playerTeamEntry.value || playerTeamEntry.value.rank <= topTeams.value.length) {
    return null;
  }

  return playerTeamEntry.value;
});

const extraTeams = computed(() => {
  const extras: RankedTeam[] = [];
  const seen = new Set(topTeams.value.map((entry) => entry.team.id));

  const add = (entry: RankedTeam | undefined) => {
    if (!entry || seen.has(entry.team.id)) {
      return;
    }

    seen.add(entry.team.id);
    extras.push(entry);
  };

  add(playerTeamFooter.value ?? undefined);

  const hoveredId = hoveredTeamId;

  if (hoveredId) {
    add((teams ?? []).find((entry) => entry.team.id === hoveredId));
  }

  return extras;
});

const teamSections = computed(() => {
  const sections: RankedTeam[][] = [topTeams.value];

  if (extraTeams.value.length > 0) {
    sections.push(extraTeams.value);
  }

  return sections;
});

const rankingGridClass =
  "grid w-full grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem] items-center gap-2 px-2";

const title = computed(() => {
  switch (kind) {
    case "teams": {
      return t("page.game.career.rankings.bestTeams");
    }

    case "players": {
      return t("page.game.career.rankings.bestPlayers");
    }

    default: {
      const _exhaustive: never = kind;

      return _exhaustive;
    }
  }
});

const teamRowClass = (entry: RankedTeam) => {
  const highlighted = hoveredTeamId === entry.team.id;

  return [
    rankingGridClass,
    "h-row-compact min-h-row-compact border-b border-default border-l-2 text-left text-sm",
    "hover:border-l-primary hover:bg-elevated",
    highlighted ? "border-l-primary bg-elevated" : "border-l-transparent",
    entry.isPlayerTeam ? "bg-elevated font-medium" : "",
  ];
};

const playerRowClass = (entry: RankedPlayer) => {
  const highlighted = hoveredTeamId === entry.teamId;

  return [
    rankingGridClass,
    "h-row-compact min-h-row-compact border-b border-default border-l-2 text-sm",
    "hover:border-l-primary hover:bg-elevated",
    highlighted ? "border-l-primary bg-elevated" : "border-l-transparent",
    entry.isUser ? "bg-elevated font-medium" : "",
  ];
};

const onTeamFocusOut = (event: FocusEvent, teamId: string) => {
  const { currentTarget: current, relatedTarget: next } = event;

  if (current instanceof Node && next instanceof Node && current.contains(next)) {
    return;
  }

  if (hoveredTeamId === teamId) {
    emit("update:hoveredTeamId", null);
  }
};
</script>

<template>
  <HubRail caption="lead" :title="title">
    <HubCard>
      <template v-if="kind === 'teams'">
        <ol
          v-for="(section, index) in teamSections"
          :key="index"
          class="flex flex-col"
          :class="index > 0 ? 'border-t border-default' : ''"
        >
          <li
            v-for="entry in section"
            :key="entry.team.id"
            v-memo="[
              entry.rank,
              Math.round(entry.points),
              entry.isPlayerTeam,
              hoveredTeamId === entry.team.id,
              index === 0 && extraTeams.length > 0,
            ]"
            tabindex="0"
            :class="[
              teamRowClass(entry),
              index === 0 && extraTeams.length ? 'last:border-b-0' : '',
            ]"
            @mouseenter="setHoveredTeam(entry.team.id)"
            @mouseleave="onRowLeave($event, entry.team.id)"
            @focusin="setHoveredTeam(entry.team.id)"
            @focusout="onTeamFocusOut($event, entry.team.id)"
          >
            <RankingHint :text="t('page.game.career.rankings.teamWorldRanking')">
              <span class="block text-right text-xs text-muted tabular-nums">
                {{ entry.rank }}
              </span>
            </RankingHint>
            <span class="min-w-0 truncate" :class="entry.isPlayerTeam ? 'text-primary' : ''">
              {{ entry.team.name }}
            </span>
            <span class="block min-w-0 truncate text-muted">
              {{ t(`page.game.career.onboarding.regions.${entry.team.region}`) }}
            </span>
            <RankingHint :text="t('page.game.career.rankings.circuitPoints')">
              <span class="block text-right text-xs tabular-nums">
                {{ Math.round(entry.points) }}
              </span>
            </RankingHint>
          </li>
        </ol>
      </template>

      <template v-else>
        <ol class="flex flex-col">
          <li
            v-for="entry in topPlayers"
            :key="playerKey(entry)"
            v-memo="[
              entry.rank,
              Math.round(entry.rating),
              entry.isUser,
              hoveredTeamId === entry.teamId,
              playerFooterItems.length > 0,
            ]"
            tabindex="0"
            :class="[playerRowClass(entry), playerFooterItems.length ? 'last:border-b-0' : '']"
            @mouseenter="setHoveredTeam(entry.teamId)"
            @mouseleave="onRowLeave($event, entry.teamId)"
            @focusin="setHoveredTeam(entry.teamId)"
            @focusout="onTeamFocusOut($event, entry.teamId)"
          >
            <span class="block text-right text-xs text-muted tabular-nums">
              {{ entry.rank }}
            </span>
            <span class="min-w-0 truncate" :class="entry.isUser ? 'text-primary' : ''">
              {{ entry.name }}
            </span>
            <span class="block min-w-0 truncate text-muted">{{ entry.teamName }}</span>
            <RankingHint :text="t('page.game.career.rankings.playerRating')">
              <span class="block text-right text-xs tabular-nums">
                {{ Math.round(entry.rating) }}
              </span>
            </RankingHint>
          </li>
        </ol>
        <ol v-if="playerFooterItems.length" class="flex flex-col border-t border-default">
          <template v-for="item in playerFooterItems" :key="playerListKey(item)">
            <li
              v-if="item.type === 'divider'"
              class="flex h-row-compact min-h-row-compact items-center border-b border-default px-2 text-xs text-muted"
            >
              {{ t("page.game.career.rankings.alsoOnRoster") }}
            </li>
            <li
              v-else
              tabindex="0"
              :class="playerRowClass(item.entry)"
              @mouseenter="setHoveredTeam(item.entry.teamId)"
              @mouseleave="onRowLeave($event, item.entry.teamId)"
              @focusin="setHoveredTeam(item.entry.teamId)"
              @focusout="onTeamFocusOut($event, item.entry.teamId)"
            >
              <span class="block text-right text-xs text-muted tabular-nums">
                {{ item.entry.rank }}
              </span>
              <span class="min-w-0 truncate" :class="item.entry.isUser ? 'text-primary' : ''">
                {{ item.entry.name }}
              </span>
              <span class="block min-w-0 truncate text-muted">{{ item.entry.teamName }}</span>
              <RankingHint :text="t('page.game.career.rankings.playerRating')">
                <span class="block text-right text-xs tabular-nums">
                  {{ Math.round(item.entry.rating) }}
                </span>
              </RankingHint>
            </li>
          </template>
        </ol>
      </template>
    </HubCard>
  </HubRail>
</template>
