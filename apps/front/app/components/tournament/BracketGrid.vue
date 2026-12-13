<script lang="ts" setup>
import { participantLogo, participantName } from "@sarpbc/utils";
import type { BracketFeeder, BracketSectionLayout, BracketZone } from "~/utils/bracket/types";
import { resolveMatchDiscoveryStatus } from "~/utils/match-discovery-analytics";
import { shortTeamName } from "~/utils/short-team-name";
import {
  BRACKET_COLUMN_GAP,
  BRACKET_MATCH_HEIGHT,
  BRACKET_MATCH_WIDTH,
  BRACKET_ROW_STEP,
  bracketMatchCenterY,
  bracketMatchLeft,
  bracketMatchTop,
} from "~/utils/bracket/geometry";

const { t } = useI18n();

const { layout, tournamentId } = defineProps<{
  layout: BracketSectionLayout;
  tournamentId: string;
}>();

const HEADER_SPACE = 28;

type RoundKind = "final" | "semifinals" | "quarterfinals" | "round";

type HeaderZone = BracketZone | "single";

const ROUND_KEYS = {
  final: {
    final: "grandFinal",
    quarterfinals: "quarterfinals",
    round: "round",
    semifinals: "semifinals",
  },
  lower: {
    final: "lowerFinal",
    quarterfinals: "lowerQuarterfinals",
    round: "lowerRound",
    semifinals: "lowerSemifinals",
  },
  single: {
    final: "final",
    quarterfinals: "quarterfinals",
    round: "round",
    semifinals: "semifinals",
  },
  upper: {
    final: "upperFinal",
    quarterfinals: "upperQuarterfinals",
    round: "upperRound",
    semifinals: "upperSemifinals",
  },
} as const satisfies Record<HeaderZone, Record<RoundKind, string>>;

const FUNNEL = [
  ["final", 1],
  ["semifinals", 2],
  ["quarterfinals", 4],
] as const satisfies [RoundKind, number][];

const roundKinds = (matchCounts: number[]) => {
  const kinds = matchCounts.map((): RoundKind => "round");

  for (const [step, [kind, maxMatches]] of FUNNEL.entries()) {
    const index = matchCounts.length - 1 - step;
    const matchCount = matchCounts[index];

    if (matchCount === undefined || matchCount > maxMatches) {
      break;
    }

    kinds[index] = kind;
  }

  return kinds;
};

const roundHeaders = computed(() => {
  const counts = new Map<HeaderZone, Map<number, number>>();
  const firstRows = new Map<HeaderZone, number>();

  for (const match of layout.matches) {
    const zone = match.zone ?? "single";
    const columns = counts.get(zone) ?? new Map<number, number>();

    columns.set(match.column, (columns.get(match.column) ?? 0) + 1);
    counts.set(zone, columns);
    firstRows.set(zone, Math.min(match.row, firstRows.get(zone) ?? match.row));
  }

  return [...counts].flatMap(([zone, columns]) => {
    const ordered = [...columns].toSorted(([a], [b]) => a - b);
    const kinds = roundKinds(ordered.map(([, matchCount]) => matchCount));

    return ordered.map(([column], index) => ({
      column,
      label: t(`components.tournament.bracket.${ROUND_KEYS[zone][kinds[index] ?? "round"]}`, {
        number: index + 1,
      }),
      top: zone === "lower" ? bracketMatchTop(firstRows.get(zone) ?? 0) : 0,
      zone,
    }));
  });
});

const containerHeight = computed(() => HEADER_SPACE + layout.height);

const containerWidth = computed(
  () => layout.columnCount * BRACKET_MATCH_WIDTH + (layout.columnCount - 1) * BRACKET_COLUMN_GAP,
);

const matchTop = (row: number) => HEADER_SPACE + bracketMatchTop(row);

const centerY = (row: number) => HEADER_SPACE + bracketMatchCenterY(row);

const connectorPaths = computed(() => {
  const matchMap = new Map(layout.matches.map((match) => [match.matchId, match]));
  const incoming = new Map<string, { linkType: "winner" | "loser"; segments: string[] }>();

  for (const connector of layout.connectors) {
    const from = matchMap.get(connector.fromMatchId);
    const to = matchMap.get(connector.toMatchId);
    const crossesZones = Boolean(from?.zone && to?.zone && from.zone !== to.zone);

    if (from && to && !(crossesZones && connector.linkType === "loser")) {
      const toX = bracketMatchLeft(to.column);
      const midX = toX - BRACKET_COLUMN_GAP / 2;
      const fromX = bracketMatchLeft(from.column) + BRACKET_MATCH_WIDTH;
      const fromY = centerY(from.row);
      const toY = centerY(to.row);
      const turn = fromY === toY ? "" : ` H ${midX} V ${toY}`;
      const known = incoming.get(to.matchId);

      incoming.set(to.matchId, {
        linkType: known?.linkType === "winner" ? "winner" : connector.linkType,
        segments: [...(known?.segments ?? []), `M ${fromX} ${fromY}${turn} H ${toX}`],
      });
    }
  }

  return [...incoming.values()].map(({ linkType, segments }) => ({
    d: segments.join(" "),
    linkType,
  }));
});

const bracketMatchStatus = (match: (typeof layout.matches)[number]) =>
  resolveMatchDiscoveryStatus({
    beginAt: match.beginAt,
    endAt: match.endAt,
    status: match.status,
  });

const feederLabel = (feeder: BracketFeeder | undefined) => {
  if (!feeder) {
    return null;
  }

  if (feeder.candidates) {
    const [teamA, teamB] = feeder.candidates;

    return t("components.match.eitherTeam", {
      teamA: shortTeamName(teamA),
      teamB: shortTeamName(teamB),
    });
  }

  switch (feeder.type) {
    case "winner": {
      return t("components.tournament.bracket.winnerOf", { match: feeder.matchName });
    }

    case "loser": {
      return t("components.tournament.bracket.loserOf", { match: feeder.matchName });
    }

    default: {
      const exhaustiveCheck: never = feeder.type;

      return exhaustiveCheck;
    }
  }
};

const ZONE_ORDER = { final: 2, lower: 1, single: 0, upper: 0 } as const satisfies Record<
  HeaderZone,
  number
>;

const roundKey = (zone: HeaderZone, column: number) => `${zone}-${column}`;

const rounds = computed(() =>
  roundHeaders.value
    .toSorted((a, b) => ZONE_ORDER[a.zone] - ZONE_ORDER[b.zone] || a.column - b.column)
    .map((header) => ({
      key: roundKey(header.zone, header.column),
      label: header.label,
      matches: layout.matches
        .filter(
          (match) => (match.zone ?? "single") === header.zone && match.column === header.column,
        )
        .toSorted((a, b) => a.row - b.row),
    })),
);

const roundOptions = computed(() =>
  rounds.value.map((round) => ({ label: round.label, value: round.key })),
);

const currentRound = () => {
  const round =
    rounds.value.find((candidate) =>
      candidate.matches.some((match) => match.winnerParticipantId === null),
    ) ?? rounds.value.at(-1);

  return round?.key ?? "";
};

const selectedRound = ref(currentRound());

watch(
  () => layout,
  () => {
    selectedRound.value = currentRound();
  },
);

usePageOptionAgentTool({
  choose: (value) => {
    selectedRound.value = value;
  },
  control: () => t("components.tournament.bracket.rounds"),
  current: selectedRound,
  options: roundOptions,
});

const selectedMatches = computed(
  () => rounds.value.find((round) => round.key === selectedRound.value)?.matches ?? [],
);
</script>

<template>
  <div class="flex w-full flex-col gap-2 md:hidden">
    <div v-if="roundOptions.length > 1" class="overflow-x-auto">
      <STabs
        variant="subtle"
        v-model="selectedRound"
        :items="roundOptions"
        :ariaLabel="t('components.tournament.bracket.rounds')"
      />
    </div>
    <TournamentMatchScoreLink
      bracket
      v-for="match in selectedMatches"
      :key="match.matchId"
      :match="{ id: match.matchId, publicId: match.publicId, slug: match.slug }"
      :name="match.name"
      :team-a-name="match.participantA && participantName(match.participantA)"
      :team-b-name="match.participantB && participantName(match.participantB)"
      :team-a-logo="match.participantA && participantLogo(match.participantA)"
      :team-b-logo="match.participantB && participantLogo(match.participantB)"
      :team-a-placeholder="feederLabel(match.feederA)"
      :team-b-placeholder="feederLabel(match.feederB)"
      :participant-a-id="match.participantAId"
      :participant-b-id="match.participantBId"
      :results="match.results"
      :winner-participant-id="match.winnerParticipantId"
      :forfeited-by="match.forfeitedBy"
      :tournament-id="tournamentId"
      :match-status="bracketMatchStatus(match)"
      discovery-source="tournament_hub"
      :discovery-status="bracketMatchStatus(match)"
    />
  </div>
  <div class="hidden w-full overflow-x-auto md:block">
    <div
      class="relative"
      :style="{
        width: `${containerWidth}px`,
        height: `${containerHeight}px`,
        minHeight: `${containerHeight}px`,
      }"
    >
      <svg
        class="pointer-events-none absolute inset-0"
        :width="containerWidth"
        :height="containerHeight"
        aria-hidden="true"
      >
        <path
          v-for="(path, index) in connectorPaths"
          :key="index"
          :d="path.d"
          fill="none"
          :class="path.linkType === 'loser' ? 'stroke-default' : 'stroke-accented'"
          stroke-width="1.5"
        />
      </svg>

      <p
        v-for="header in roundHeaders"
        :key="`${header.zone}-${header.column}`"
        class="absolute flex items-center truncate text-xs font-medium text-muted"
        :style="{
          left: `${bracketMatchLeft(header.column)}px`,
          top: `${header.top}px`,
          height: `${HEADER_SPACE}px`,
          width: `${BRACKET_MATCH_WIDTH}px`,
        }"
      >
        {{ header.label }}
      </p>

      <div
        v-for="match in layout.matches"
        :key="match.matchId"
        class="absolute"
        :style="{
          left: `${bracketMatchLeft(match.column)}px`,
          top: `${matchTop(match.row)}px`,
          width: `${BRACKET_MATCH_WIDTH}px`,
        }"
      >
        <TournamentMatchScoreLink
          bracket
          compact
          :match="{ id: match.matchId, publicId: match.publicId, slug: match.slug }"
          :name="match.name"
          :team-a-name="match.participantA && participantName(match.participantA)"
          :team-b-name="match.participantB && participantName(match.participantB)"
          :team-a-logo="match.participantA && participantLogo(match.participantA)"
          :team-b-logo="match.participantB && participantLogo(match.participantB)"
          :team-a-placeholder="feederLabel(match.feederA)"
          :team-b-placeholder="feederLabel(match.feederB)"
          :participant-a-id="match.participantAId"
          :participant-b-id="match.participantBId"
          :results="match.results"
          :winner-participant-id="match.winnerParticipantId"
          :forfeited-by="match.forfeitedBy"
          :tournament-id="tournamentId"
          :match-status="bracketMatchStatus(match)"
          discovery-source="tournament_hub"
          :discovery-status="bracketMatchStatus(match)"
        />
      </div>
    </div>
  </div>
</template>
