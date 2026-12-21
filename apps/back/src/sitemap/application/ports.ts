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
