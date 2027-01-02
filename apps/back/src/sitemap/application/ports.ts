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
  touchedStages: (since: Date) => Promise<TouchedStageRow[]>;
  touchedMatches: (since: Date) => Promise<TouchedMatchRow[]>;
  contracts: () => Promise<ContractPageRow[]>;
}

export interface AnnouncedSignatures {
  read: (subjects: readonly string[]) => Promise<(string | null)[]>;
  write: (signatures: ReadonlyMap<string, string>) => Promise<void>;
}

export interface PageSubmission {
  submit: (paths: readonly string[]) => Promise<boolean>;
}

export interface SitemapQueries {
  news: () => Promise<SlugSitemapRow[]>;
  weeklyDigests: () => Promise<WeeklyDigestSitemapRow[]>;
  stages: () => Promise<StageSitemapRow[]>;
  matches: () => Promise<MatchSitemapRow[]>;
  playerSlugs: () => Promise<string[]>;
  playerStatsSlugs: () => Promise<string[]>;
  staffSlugs: () => Promise<string[]>;
  teams: () => Promise<TeamSitemapRow[]>;
  countryCodes: () => Promise<string[]>;
  forumPosts: () => Promise<ForumPostSitemapRow[]>;
}
