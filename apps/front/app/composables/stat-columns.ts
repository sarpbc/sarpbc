import type { TableColumn } from "@sarpbc/design";
import type { PlayerStatCounts, PlayerStatLine } from "@sarpbc/types";

type Count = keyof PlayerStatCounts;

type CountPerGame = `${Count}PerGame`;

type Percentage = "goalParticipation" | "shootingPercentage";

export type StatColumn = "rating" | "games" | Percentage | Count | CountPerGame;

const PER_GAME = {
  assistsPerGame: "assists",
  demolitionsPerGame: "demolitions",
  goalsPerGame: "goals",
  savesPerGame: "saves",
  shotsPerGame: "shots",
} as const satisfies Record<CountPerGame, Count>;

const TOTALS = ["goals", "assists", "saves", "demolitions"] as const;

const AVERAGES = ["goalsPerGame", "assistsPerGame", "savesPerGame", "demolitionsPerGame"] as const;

export const TOTAL_STAT_COLUMNS: readonly StatColumn[] = [
  "rating",
  "games",
  ...TOTALS,
  "goalParticipation",
];

export const PER_GAME_STAT_COLUMNS: readonly StatColumn[] = [
  "rating",
  "games",
  ...AVERAGES,
  "goalParticipation",
];

export const ALL_STAT_COLUMNS: readonly StatColumn[] = [
  "rating",
  "games",
  "goals",
  "shots",
  "assists",
  "saves",
  "demolitions",
  "goalsPerGame",
  "shotsPerGame",
  "assistsPerGame",
  "savesPerGame",
  "demolitionsPerGame",
  "shootingPercentage",
  "goalParticipation",
];

export const CAREER_STAT_COLUMNS: readonly StatColumn[] = [
  "rating",
  "games",
  "goals",
  "shots",
  "assists",
  "saves",
  "demolitions",
  "shootingPercentage",
  "goalParticipation",
];

const WIDE_COLUMNS: ReadonlySet<StatColumn> = new Set([
  "shots",
  "shotsPerGame",
  "shootingPercentage",
]);

export const statValue = (line: PlayerStatLine, column: StatColumn) => {
  switch (column) {
    case "rating":
    case "games":
    case "goalParticipation":
    case "shootingPercentage": {
      return line[column];
    }

    case "goals":
    case "shots":
    case "assists":
    case "saves":
    case "demolitions": {
      return line.totals[column];
    }

    case "goalsPerGame":
    case "shotsPerGame":
    case "assistsPerGame":
    case "savesPerGame":
    case "demolitionsPerGame": {
      return line.perGame[PER_GAME[column]];
    }

    default: {
      const unreachable: never = column;

      return unreachable;
    }
  }
};

const PER_GAME_COLUMNS: Partial<Record<StatColumn, CountPerGame>> = {
  assists: "assistsPerGame",
  demolitions: "demolitionsPerGame",
  goals: "goalsPerGame",
  saves: "savesPerGame",
  shots: "shotsPerGame",
};

/** The per-game column of a total, `null` for a figure that is not a count. */
export const perGameColumn = (column: StatColumn) => PER_GAME_COLUMNS[column] ?? null;

const isPerGame = (column: StatColumn): column is CountPerGame => column in PER_GAME;

/** The names, formats and table columns of the player stats. */
export const useStatColumns = () => {
  const { t, locale } = useI18n();

  const numberFormat = computed(() => new Intl.NumberFormat(locale.value));

  const averageFormat = computed(
    () =>
      new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
  );

  const percentFormat = computed(
    () =>
      new Intl.NumberFormat(locale.value, {
        maximumFractionDigits: 1,
        minimumFractionDigits: 1,
        style: "percent",
      }),
  );

  const statName = (column: StatColumn) =>
    isPerGame(column)
      ? t("page.tournaments.stats.perGameStat", {
          stat: t(`page.tournaments.stats.metric.${PER_GAME[column]}`),
        })
      : t(`page.tournaments.stats.metric.${column}`);

  const shortName = (column: StatColumn) =>
    isPerGame(column)
      ? `${t(`page.tournaments.stats.columns.${PER_GAME[column]}.short`)}/${t("page.tournaments.stats.columns.games.short")}`
      : t(`page.tournaments.stats.columns.${column}.short`);

  const description = (column: StatColumn) =>
    isPerGame(column) ? statName(column) : t(`page.tournaments.stats.columns.${column}.label`);

  const displayStat = (line: PlayerStatLine, column: StatColumn) => {
    const value = statValue(line, column);

    if (value === null) {
      return "–";
    }

    if (column === "goalParticipation" || column === "shootingPercentage") {
      return percentFormat.value.format(value / 100);
    }

    return column === "rating" || isPerGame(column)
      ? averageFormat.value.format(value)
      : numberFormat.value.format(value);
  };

  const statHeader = (column: StatColumn) => () =>
    h(
      "abbr",
      { "aria-label": description(column), class: "no-underline", title: description(column) },
      shortName(column),
    );

  const statTableColumns = <Line extends PlayerStatLine>(columns: readonly StatColumn[]) =>
    columns.map<TableColumn<Line>>((column) => ({
      cell: ({ row }) => displayStat(row.original, column),
      header: statHeader(column),
      id: column,
      meta: { align: "end", wide: WIDE_COLUMNS.has(column) },
      sortDescFirst: true,
    }));

  return { displayStat, statHeader, statName, statTableColumns };
};
