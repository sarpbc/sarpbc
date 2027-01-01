import { isNonEmptyDateInput } from "@sarpbc/utils";

export type TournamentStatus = "live" | "upcoming" | "finished";

export const getTournamentStatus = (
  tournament: { beginAt?: Date | string | null; endAt?: Date | string | null },
  now = Date.now(),
) => {
  const beginAt = isNonEmptyDateInput(tournament.beginAt)
    ? new Date(tournament.beginAt).getTime()
    : null;

  const endAt = isNonEmptyDateInput(tournament.endAt) ? new Date(tournament.endAt).getTime() : null;

  if (beginAt === null) {
    return null;
  }

  if (endAt !== null && endAt < now) {
    return "finished";
  }

  if (beginAt <= now) {
    return "live";
  }

  return "upcoming";
};

export const tournamentStatusLabelKey = (status: TournamentStatus) => {
  switch (status) {
    case "live": {
      return "page.tournaments.id.status.live";
    }

    case "upcoming": {
      return "page.tournaments.id.status.upcoming";
    }

    case "finished": {
      return "page.tournaments.id.status.finished";
    }

    default: {
      const _exhaustive: never = status;

      return _exhaustive;
    }
  }
};

const withPlainSpaces = (text: string) => text.replaceAll(/\p{Zs}/gu, " ");

export const formatTournamentShortDateRange = (
  beginAt: Date | string | null | undefined,
  endAt: Date | string | null | undefined,
  locale: string,
  { withYear = false }: { withYear?: boolean } = {},
) => {
  const begin = isNonEmptyDateInput(beginAt) ? new Date(beginAt) : null;

  if (!begin || Number.isNaN(begin.getTime())) {
    return null;
  }

  const formatter = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: withYear ? "numeric" : undefined,
  });

  const end = isNonEmptyDateInput(endAt) ? new Date(endAt) : null;

  if (!end || Number.isNaN(end.getTime()) || end < begin) {
    return formatter.format(begin);
  }

  return withPlainSpaces(formatter.formatRange(begin, end));
};

export const formatTournamentDateRange = (
  beginAt: Date | string | null | undefined,
  endAt: Date | string | null | undefined,
  locale: string,
) => {
  if (!isNonEmptyDateInput(beginAt) && !isNonEmptyDateInput(endAt)) {
    return null;
  }

  const formatter = mediumCalendarDayFormatter(locale);

  if (isNonEmptyDateInput(beginAt) && isNonEmptyDateInput(endAt)) {
    const begin = new Date(beginAt);
    const end = new Date(endAt);

    if (Number.isNaN(begin.getTime()) || Number.isNaN(end.getTime())) {
      return null;
    }

    return `${formatter.format(begin)} – ${formatter.format(end)}`;
  }

  const singleSource = isNonEmptyDateInput(beginAt) ? beginAt : endAt;

  if (!isNonEmptyDateInput(singleSource)) {
    return null;
  }

  const single = new Date(singleSource);

  if (Number.isNaN(single.getTime())) {
    return null;
  }

  return formatter.format(single);
};
