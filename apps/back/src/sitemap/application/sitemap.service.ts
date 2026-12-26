import type { SitemapEntry, SitemapKind } from "@sarpbc/types";
import {
  countryPath,
  forumPostPath,
  forumPostSlug,
  isKnownTeamName,
  isoWeekIdFromDate,
  participantName,
  matchPath,
  newsPath,
  newsWeekPath,
  playerPath,
  playerStatsPath,
  staffPath,
  teamPath,
  teamRosterPath,
  tournamentEventPath,
  tournamentStagePath,
} from "@sarpbc/utils";
import { matchPublicSlug } from "../../tournament/domain/match";
import type {
  MatchSitemapRow,
  SitemapQueries,
  StageSitemapRow,
  WeeklyDigestSitemapRow,
} from "./ports";

const dated = (path: string, lastmod: Date) =>
  ({ lastmod: lastmod.toISOString(), path }) satisfies SitemapEntry;

const undated = (path: string) => ({ lastmod: null, path }) satisfies SitemapEntry;

const latestByKey = (rows: { key: string; lastmod: Date }[]) => {
  const latest = new Map<string, Date>();

  for (const { key, lastmod } of rows) {
    const current = latest.get(key);

    if (!current || current < lastmod) {
      latest.set(key, lastmod);
    }
  }

  return latest;
};

const weekEntries = (digests: WeeklyDigestSitemapRow[]) =>
  [
    ...latestByKey(
      digests.map(({ publishedAt, lastmod }) => ({ key: isoWeekIdFromDate(publishedAt), lastmod })),
    ),
  ].map(([week, lastmod]) => dated(newsWeekPath(week), lastmod)) satisfies SitemapEntry[];

const tournamentEntries = (stages: StageSitemapRow[]) => {
  const eventLastmods = latestByKey(
    stages.map(({ eventSlug, lastmod }) => ({ key: eventSlug, lastmod })),
  );

  return [
    ...[...eventLastmods].map(([slug, lastmod]) => dated(tournamentEventPath(slug), lastmod)),
    ...stages.flatMap(({ eventSlug, slug, lastmod, hasMatches }) =>
      hasMatches ? [dated(tournamentStagePath(eventSlug, slug), lastmod)] : [],
    ),
  ] satisfies SitemapEntry[];
};

export const isListedMatch = ({
  status,
  participants,
}: Pick<MatchSitemapRow, "status" | "participants">) =>
  status !== "canceled" &&
  participants.filter((participant) => isKnownTeamName(participantName(participant))).length === 2;

export class SitemapService {
  constructor(private readonly queries: SitemapQueries) {}

  async entries(kind: SitemapKind) {
    switch (kind) {
      case "news": {
        const [news, digests] = await Promise.all([
          this.queries.news(),
          this.queries.weeklyDigests(),
        ]);

        return [
          ...news.map(({ slug, lastmod }) => dated(newsPath(slug), lastmod)),
          ...weekEntries(digests),
        ] satisfies SitemapEntry[];
      }

      case "tournaments": {
        return tournamentEntries(await this.queries.stages());
      }

      case "matches": {
        const matches = await this.queries.matches();

        return matches
          .filter(isListedMatch)
          .map((match) => dated(matchPath(match.publicId, matchPublicSlug(match)), match.lastmod));
      }

      case "players": {
        const [slugs, statsSlugs] = await Promise.all([
          this.queries.playerSlugs(),
          this.queries.playerStatsSlugs(),
        ]);

        return [
          ...slugs.map((slug) => undated(playerPath(slug))),
          ...statsSlugs.map((slug) => undated(playerStatsPath(slug))),
        ] satisfies SitemapEntry[];
      }

      case "staff": {
        const slugs = await this.queries.staffSlugs();

        return slugs.map((slug) => undated(staffPath(slug)));
      }

      case "teams": {
        const teams = await this.queries.teams();

        return teams.flatMap(({ slug, hasRoster }) => [
          undated(teamPath(slug)),
          ...(hasRoster ? [undated(teamRosterPath(slug))] : []),
        ]);
      }

      case "countries": {
        const codes = await this.queries.countryCodes();

        return codes.map((code) => undated(countryPath(code)));
      }

      case "forum": {
        const posts = await this.queries.forumPosts();

        return posts.map(({ publicId, title, lastmod }) =>
          dated(forumPostPath(publicId, forumPostSlug(title)), lastmod),
        );
      }

      default: {
        const unhandled: never = kind;

        return unhandled satisfies SitemapEntry[];
      }
    }
  }
}
