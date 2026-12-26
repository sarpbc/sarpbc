import type { ContractRole } from "@sarpbc/types";
import type { MatchSlugSource } from "../../tournament/domain/match";

export interface SlugSitemapRow {
  slug: string;
  lastmod: Date;
}

export interface WeeklyDigestSitemapRow {
  publishedAt: Date;
  lastmod: Date;
}

export interface StageSitemapRow {
  slug: string;
  eventSlug: string;
  lastmod: Date;
  hasMatches: boolean;
}

export interface MatchSitemapRow extends MatchSlugSource {
  publicId: number;
  status: string | null;
  lastmod: Date;
}

export interface TeamSitemapRow {
  slug: string;
  hasRoster: boolean;
}

export interface ForumPostSitemapRow {
  publicId: number;
  title: string;
  lastmod: Date;
}

export interface TouchedStageRow {
  id: string;
  slug: string;
  eventSlug: string;
  name: string;
  beginAt: Date | null;
  endAt: Date | null;
  hasMatches: boolean;
}

export interface TouchedMatchRow extends MatchSlugSource {
  id: string;
  publicId: number;
  status: string | null;
  beginAt: Date | null;
  winnerId: string | null;
  /** Series score of each side, in side order. */
  scores: number[];
  teamSlugs: string[];
}

export interface ContractPageRow {
  id: string;
  playerSlug: string;
  teamSlug: string;
  role: ContractRole;
  startDate: Date;
  endDate: Date | null;
}

export interface PageChangeQueries {
  /** Stages written since `since`, or holding a match written since then. */
  touchedStages: (since: Date) => Promise<TouchedStageRow[]>;
  /** WARNING: a sync rewrites every match it reads, so a touched match may hold no change. */
  touchedMatches: (since: Date) => Promise<TouchedMatchRow[]>;
  /** Every contract between a player and a team that were not merged away. */
  contracts: () => Promise<ContractPageRow[]>;
}

/** What each subject looked like when its pages were last announced. */
export interface AnnouncedSignatures {
  /** The stored signature of each subject, in order; null for one never announced. */
  read: (subjects: readonly string[]) => Promise<(string | null)[]>;
  write: (signatures: ReadonlyMap<string, string>) => Promise<void>;
}

export interface PageSubmission {
  /** Resolves to whether search engines accepted the notification. */
  submit: (paths: readonly string[]) => Promise<boolean>;
}

export interface SitemapQueries {
  news: () => Promise<SlugSitemapRow[]>;
  weeklyDigests: () => Promise<WeeklyDigestSitemapRow[]>;
  stages: () => Promise<StageSitemapRow[]>;
  matches: () => Promise<MatchSitemapRow[]>;
  playerSlugs: () => Promise<string[]>;
  /** Players with enough games for their stats page to be indexed. */
  playerStatsSlugs: () => Promise<string[]>;
  staffSlugs: () => Promise<string[]>;
  teams: () => Promise<TeamSitemapRow[]>;
  countryCodes: () => Promise<string[]>;
  forumPosts: () => Promise<ForumPostSitemapRow[]>;
}
