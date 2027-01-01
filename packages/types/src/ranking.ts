import type { TeamLogos } from "./team";

export const RANKING_SIZE = 50;

/** Regions of the RLCS regional leagues. */
export const RANKING_REGIONS = ["eu", "na", "sam", "mena", "oce", "apac", "ssa"] as const;

export type RankingRegion = (typeof RANKING_REGIONS)[number];

/** Winner, runner-up, then the brackets a result counts in: top 4, top 8 and top 16. */
export const RANKING_PLACES = [1, 2, 4, 8, 16] as const;

export type RankingPlace = (typeof RANKING_PLACES)[number];

/** Shares are percentages, `fullMonths` and `expiryMonths` are ages of a result in months. */
export interface RankingSettings {
  firstShare: number;
  secondShare: number;
  topFourShare: number;
  topEightShare: number;
  topSixteenShare: number;
  /** Part of a result kept by a team that still fields two of the players who earned it. */
  partialRosterShare: number;
  fullMonths: number;
  expiryMonths: number;
}

export interface RankingCategoryInput {
  name: string;
  /** Points of the event's winner. */
  points: number;
}

export interface RankingCategory extends RankingCategoryInput {
  id: string;
}

/** An event of the ranking window, as staff classify it. */
export interface RankingEvent {
  id: string;
  name: string;
  slug: string;
  endAt: string;
  categoryId: string | null;
  /** Teams with points in this event that no known roster lets the ranking credit. */
  missingRosters: string[];
}

export interface RankingTeam extends TeamLogos {
  name: string;
  slug: string;
}

export interface RankingPlayer {
  name: string;
  slug: string;
}

export interface RankingResult {
  event: { name: string; slug: string };
  /** Name of the team the players earned the result with. */
  teamName: string;
  place: RankingPlace;
  points: number;
}

export interface RankingEntry {
  rank: number;
  team: RankingTeam;
  players: RankingPlayer[];
  points: number;
  results: RankingResult[];
}

export interface Ranking {
  entries: RankingEntry[];
}
