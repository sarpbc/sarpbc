import type { TeamLogos } from "./team";

export const RANKING_SIZE = 50;

export const RANKING_REGIONS = ["eu", "na", "sam", "mena", "oce", "apac", "ssa"] as const;

export type RankingRegion = (typeof RANKING_REGIONS)[number];

export const RANKING_PLACES = [1, 2, 4, 8, 16] as const;

export type RankingPlace = (typeof RANKING_PLACES)[number];

export interface RankingSettings {
  firstShare: number;
  secondShare: number;
  topFourShare: number;
  topEightShare: number;
  topSixteenShare: number;
  partialRosterShare: number;
  fullMonths: number;
  expiryMonths: number;
}

export interface RankingCategoryInput {
  name: string;
  points: number;
}

export interface RankingCategory extends RankingCategoryInput {
  id: string;
}

export interface RankingEvent {
  id: string;
  name: string;
  slug: string;
  endAt: string;
  categoryId: string | null;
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
