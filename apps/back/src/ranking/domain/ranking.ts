import { RANKING_PLACES } from "@sarpbc/types";
import type { RankingPlace, RankingRegion, RankingSettings } from "@sarpbc/types";

const FULL_ROSTER = 3;
const CORE_ROSTER = 2;
const MONTH_MS = 30.4375 * 24 * 60 * 60 * 1000;

export const REGIONAL_LEAGUE_SLUGS = {
  apac: "rl-rlcs-apac",
  eu: "rl-eu-rlcs",
  mena: "rl-rlcs-mena",
  na: "rl-na-rlcs",
  oce: "rl-rlcs-lets-play-live-oceanic-championship",
  sam: "rl-south-america-grand-series",
  ssa: "rlcs-ssa",
} as const satisfies Record<RankingRegion, string>;

export interface RankedSeries {
  at: Date;
  winnerTeamId: string;
  teamIds: string[];
}

export interface Placement {
  teamId: string;
  place: RankingPlace;
}

/** Teams ranked by when they left the event: the later a team's last series, the better its place. Below the top sixteen a team has none. */
export const placements = (series: readonly RankedSeries[]) => {
  const last = new Map<string, { at: number; won: boolean }>();

  for (const { at, teamIds, winnerTeamId } of series) {
    for (const teamId of teamIds) {
      const known = last.get(teamId);

      if (!known || at.getTime() >= known.at) {
        last.set(teamId, { at: at.getTime(), won: teamId === winnerTeamId });
      }
    }
  }

  return [...last]
    .toSorted(
      ([idA, a], [idB, b]) =>
        b.at - a.at || Number(b.won) - Number(a.won) || idA.localeCompare(idB),
    )
    .flatMap(([teamId], index) => {
      const place = RANKING_PLACES.find((limit) => index < limit);

      return place ? [{ place, teamId } satisfies Placement] : [];
    });
};

const percentFor = (place: RankingPlace, settings: RankingSettings) => {
  switch (place) {
    case 1: {
      return settings.firstShare;
    }

    case 2: {
      return settings.secondShare;
    }

    case 4: {
      return settings.topFourShare;
    }

    case 8: {
      return settings.topEightShare;
    }

    case 16: {
      return settings.topSixteenShare;
    }

    default: {
      const exhaustive: never = place;

      return exhaustive;
    }
  }
};

export const placementShare = (place: RankingPlace, settings: RankingSettings) =>
  percentFor(place, settings) / 100;

export const ageShare = (
  endAt: Date,
  now: Date,
  { fullMonths, expiryMonths }: Pick<RankingSettings, "fullMonths" | "expiryMonths">,
) => {
  const months = (now.getTime() - endAt.getTime()) / MONTH_MS;

  if (months <= fullMonths) {
    return 1;
  }

  return Math.max(0, (expiryMonths - months) / (expiryMonths - fullMonths));
};

export const windowStart = (now: Date, expiryMonths: number) =>
  new Date(now.getTime() - expiryMonths * MONTH_MS);

/** The first source that names a whole trio, or the first that names at least its core. */
export const knownRoster = (sources: readonly (readonly string[])[]) =>
  sources.find((players) => players.length >= FULL_ROSTER) ??
  sources.find((players) => players.length >= CORE_ROSTER) ??
  null;

/** A result belongs to the team that fields at least two of its players today. */
export const creditedTeam = (
  roster: readonly string[],
  currentTeams: ReadonlyMap<string, string>,
  settings: Pick<RankingSettings, "partialRosterShare">,
) => {
  const teams = roster.flatMap((playerId) => currentTeams.get(playerId) ?? []);

  const best = [...Map.groupBy(teams, (teamId) => teamId)]
    .map(([teamId, players]) => ({ kept: players.length, teamId }))
    .toSorted((a, b) => b.kept - a.kept || a.teamId.localeCompare(b.teamId))
    .at(0);

  if (best === undefined || best.kept < CORE_ROSTER) {
    return null;
  }

  return {
    share: best.kept >= FULL_ROSTER ? 1 : settings.partialRosterShare / 100,
    teamId: best.teamId,
  };
};
