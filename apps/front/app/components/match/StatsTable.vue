<script lang="ts" setup>
import { participantLogo, participantName, playerPath, teamPath } from "@sarpbc/utils";
import type { Heatmap, MatchGamePlayerStats, MatchGameStats } from "@sarpbc/types";
import type { TournamentParticipant } from "~/types/tournament";

const { games, matchId, participants } = defineProps<{
  games: MatchGameStats[];
  matchId: string;
  participants: TournamentParticipant[];
}>();

const { t, locale } = useI18n();

const COLUMNS = ["goals", "assists", "saves", "demolitions"] as const;

const TOTAL = "total";

const initialSelection = (current: MatchGameStats[]) =>
  current.length > 1 ? TOTAL : String(current[0]?.number ?? 1);

const selected = ref(initialSelection(games));

watch(
  () => games,
  (current) => (selected.value = initialSelection(current)),
);

const playerKey = (row: MatchGamePlayerStats) => row.player?.id ?? row.name;

const seriesRating = (rows: MatchGamePlayerStats[]) => {
  let seconds = 0;
  let weighted = 0;

  for (const row of rows) {
    if (row.rating !== null && row.secondsPlayed !== null) {
      seconds += row.secondsPlayed;
      weighted += row.rating * row.secondsPlayed;
    }
  }

  return seconds === 0 ? null : { rating: weighted / seconds, secondsPlayed: seconds };
};

const sumPlayers = (rows: MatchGamePlayerStats[]) => {
  const totals = new Map<string, MatchGamePlayerStats>();

  for (const row of rows) {
    const total = totals.get(playerKey(row));

    totals.set(
      playerKey(row),
      total
        ? {
            ...total,
            assists: total.assists + row.assists,
            demolitions: total.demolitions + row.demolitions,
            goals: total.goals + row.goals,
            saves: total.saves + row.saves,
            shots: total.shots + row.shots,
            ...seriesRating([total, row]),
          }
        : { ...row },
    );
  }

  return [...totals.values()];
};

const totalGame = computed(
  () =>
    ({
      ballchasingIds: [],
      number: 0,
      playedAt: null,
      teams: participants.map(({ id: participantId }) => {
        const teams = games.flatMap((entry) =>
          entry.teams.filter((team) => team.participantId === participantId),
        );

        return {
          goals: teams.reduce((sum, team) => sum + team.goals, 0),
          participantId,
          players: sumPlayers(teams.flatMap((team) => team.players)),
        };
      }),
    }) satisfies MatchGameStats,
);

const isTotal = computed(() => selected.value === TOTAL);

const game = computed(() =>
  isTotal.value
    ? totalGame.value
    : (games.find((candidate) => String(candidate.number) === selected.value) ?? games[0]),
);

const tabs = computed(() => [
  ...(games.length > 1 ? [{ label: t("page.match.detail.stats.total"), value: TOTAL }] : []),
  ...games.map((candidate) => ({
    label: t("page.match.detail.stats.game", { number: candidate.number }),
    value: String(candidate.number),
  })),
]);

usePageOptionAgentTool({
  choose: (value) => {
    selected.value = value;
  },
  control: () => t("page.match.detail.stats.games"),
  current: selected,
  options: tabs,
});

const playerLabel = (row: MatchGamePlayerStats) => row.player?.name ?? row.name;

const teams = computed(() => {
  const current = game.value;

  if (!current) {
    return [];
  }

  const order = participants.map((participant) => participant.id);

  return [...current.teams]
    .toSorted((a, b) => order.indexOf(a.participantId) - order.indexOf(b.participantId))
    .map((team) => {
      const participant = participants.find((entry) => entry.id === team.participantId);

      return {
        ...team,
        logo: participant ? participantLogo(participant) : null,
        name: (participant && participantName(participant)) || t("page.match.detail.unknownTeam"),
        players: team.players.toSorted(
          (a, b) =>
            (b.rating ?? 0) - (a.rating ?? 0) ||
            b.goals - a.goals ||
            playerLabel(a).localeCompare(playerLabel(b)),
        ),
        slug: participant?.team?.slug ?? null,
      };
    });
});

const { data: heatmaps } = useLazyAsyncData(
  () => `match-heatmaps-${matchId}`,
  () => getMatchHeatmaps(matchId),
  { default: () => null, server: false, watch: [() => matchId] },
);

const heatmapsByTeam = computed(() => {
  const chosen = isTotal.value
    ? games
    : games.filter(({ number }) => number === game.value?.number);

  const byTeam = new Map<string, Map<string, Heatmap[]>>();

  for (const { number, players } of heatmaps.value?.games ?? []) {
    const statsGame = chosen.find((candidate) => candidate.number === number);

    for (const entry of statsGame ? players : []) {
      const participantId = statsGame?.teams[entry.side === "blue" ? 0 : 1]?.participantId;
      const key = entry.player?.id ?? entry.name;

      if (participantId !== undefined) {
        const team = byTeam.get(participantId) ?? new Map<string, Heatmap[]>();

        team.set(key, [...(team.get(key) ?? []), entry.heatmap]);
        byTeam.set(participantId, team);
      }
    }
  }

  return byTeam;
});

const teamHeatmaps = (participantId: string, players: MatchGamePlayerStats[]) => {
  const team = heatmapsByTeam.value.get(participantId);

  return players.flatMap((row) => {
    const parts = team?.get(playerKey(row));

    return parts
      ? [{ heatmap: sumHeatmaps(parts), key: playerKey(row), name: playerLabel(row) }]
      : [];
  });
};

const hasRatings = computed(() =>
  teams.value.some((team) => team.players.some((row) => row.rating !== null)),
);

const ratingFormat = computed(
  () => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
);

const bestRating = computed(() =>
  Math.max(0, ...teams.value.flatMap((team) => team.players.map((row) => row.rating ?? 0))),
);

const best = computed(
  () =>
    new Map(
      COLUMNS.map((column) => [
        column,
        Math.max(0, ...teams.value.flatMap((team) => team.players.map((row) => row[column]))),
      ]),
    ),
);
</script>

<template>
  <div v-if="game" class="flex flex-col gap-3">
    <div v-if="games.length > 1" class="flex h-row items-center">
      <STabs
        variant="subtle"
        v-model="selected"
        :items="tabs"
        :ariaLabel="t('page.match.detail.stats.games')"
      />
    </div>

    <HubPanel v-for="team in teams" :key="team.participantId">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <caption class="sr-only">
            {{
              isTotal
                ? t("page.match.detail.stats.totalCaption")
                : t("page.match.detail.stats.caption", { number: game.number })
            }}
          </caption>
          <thead>
            <tr class="h-row-dense bg-elevated text-xs text-muted">
              <th scope="col" class="max-w-0 px-3 text-left font-normal">
                <SLink
                  v-if="team.slug"
                  :to="$localePath(teamPath(team.slug))"
                  class="inline-flex max-w-full items-center gap-2 align-middle text-sm font-medium text-highlighted"
                >
                  <TeamImg :team-name="team.name" :logo="team.logo" size="xs" />
                  <span class="truncate">{{ team.name }}</span>
                </SLink>
                <span
                  v-else
                  class="inline-flex max-w-full items-center gap-2 align-middle text-sm font-medium text-highlighted"
                >
                  <TeamImg :team-name="team.name" :logo="team.logo" size="xs" />
                  <span class="truncate">{{ team.name }}</span>
                </span>
              </th>
              <th v-if="hasRatings" scope="col" class="w-14 px-3 text-right font-normal">
                <abbr
                  :title="t('page.tournaments.stats.columns.rating.label')"
                  class="no-underline"
                >
                  {{ t("page.tournaments.stats.columns.rating.short") }}
                </abbr>
              </th>
              <th
                v-for="column in COLUMNS"
                :key="column"
                scope="col"
                class="w-12 px-3 text-right font-normal"
              >
                <abbr
                  :title="t(`page.match.detail.stats.columns.${column}.label`)"
                  class="no-underline"
                >
                  {{ t(`page.match.detail.stats.columns.${column}.short`) }}
                </abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in team.players"
              :key="index"
              class="relative h-row-dense"
              :class="{ 'interactive-surface': row.player }"
            >
              <th scope="row" class="max-w-0 px-3 text-left font-normal">
                <span class="flex min-w-0 items-center gap-2">
                  <FlagIcon :nationality="row.player?.nationality" class="shrink-0" />
                  <SLink
                    v-if="row.player"
                    :to="$localePath(playerPath(row.player.slug))"
                    class="truncate after:absolute after:inset-0"
                  >
                    {{ playerLabel(row) }}
                  </SLink>
                  <span v-else class="truncate text-muted">{{ playerLabel(row) }}</span>
                </span>
              </th>
              <td
                v-if="hasRatings"
                class="px-3 text-right tabular-nums"
                :class="
                  row.rating !== null && row.rating === bestRating
                    ? 'font-medium text-highlighted'
                    : 'text-default'
                "
              >
                {{ row.rating === null ? "–" : ratingFormat.format(row.rating) }}
              </td>
              <td
                v-for="column in COLUMNS"
                :key="column"
                class="px-3 text-right tabular-nums"
                :class="
                  row[column] > 0 && row[column] === best.get(column)
                    ? 'font-medium text-highlighted'
                    : 'text-default'
                "
              >
                {{ row[column] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="teamHeatmaps(team.participantId, team.players).length > 0"
        class="flex flex-col gap-2 border-t border-default p-3"
      >
        <p class="text-xs text-muted">{{ t("components.heatmap.orientation") }}</p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatsHeatmap
            v-for="entry in teamHeatmaps(team.participantId, team.players)"
            :key="entry.key"
            :heatmap="entry.heatmap"
            :name="entry.name"
            compact
          />
        </div>
      </div>
    </HubPanel>
  </div>
</template>
