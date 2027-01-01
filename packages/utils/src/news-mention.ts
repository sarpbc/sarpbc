import type { MatchBlockSelector } from "@sarpbc/types";
import { unlocalizedPath } from "./entity-path";
import { UUID_PATTERN } from "./entity-slug";
import { extractNewsEntityTags } from "./news-entity-tag";
import { extractNewsMatchBlocks } from "./news-match-block";
import { internalSitePath } from "./site-link";
import { isNonEmptyString } from "./text";

export const NEWS_MENTION_KINDS = ["player", "team", "tournament"] as const;

export type NewsMentionKind = (typeof NEWS_MENTION_KINDS)[number];

export interface NewsMention {
  kind: NewsMentionKind;
  slug: string;
}

export interface NewsMentionRefs {
  players: string[];
  teams: string[];
  eventSlugs: string[];
  tournamentIds: string[];
  matchIds: string[];
}

const LINK_TARGET = /\]\(\s*<?(?<markdown>[^)\s>]+)|href\s*=\s*"(?<html>[^"]+)"/gu;
const ENTITY_PAGE = /^\/(?<section>player|team|tournaments)\/(?<ref>[a-z0-9-]+)(?=[/?#]|$)/iu;

const entityPageRef = (href: string, siteOrigin: string) => {
  const path = internalSitePath(href, siteOrigin);
  const groups = path === null ? undefined : ENTITY_PAGE.exec(unlocalizedPath(path))?.groups;

  return groups?.section === undefined || groups.ref === undefined
    ? []
    : [{ ref: groups.ref.toLowerCase(), section: groups.section.toLowerCase() }];
};

const linkedPages = (content: string, siteOrigin: string) =>
  [...content.matchAll(LINK_TARGET)].flatMap(({ groups }) =>
    entityPageRef(groups?.markdown ?? groups?.html ?? "", siteOrigin),
  );

const matchBlockRefs = (block: MatchBlockSelector) => {
  switch (block.kind) {
    case "match": {
      return { matchIds: [block.id], tournamentIds: [] };
    }

    case "matches": {
      return { matchIds: block.ids, tournamentIds: [] };
    }

    case "tournament": {
      return { matchIds: [], tournamentIds: [block.id] };
    }

    case "team": {
      return { matchIds: [], tournamentIds: [] };
    }

    default: {
      const _exhaustive: never = block;

      return _exhaustive;
    }
  }
};

const sortedUnique = (values: string[]) => [...new Set(values)].toSorted();

export const extractNewsMentionRefs = (
  contents: readonly (string | null | undefined)[],
  siteOrigin: string,
) => {
  const bodies = contents.filter((content) => isNonEmptyString(content));
  const tags = bodies.flatMap((content) => extractNewsEntityTags(content));
  const pages = bodies.flatMap((content) => linkedPages(content, siteOrigin));
  const blocks = bodies.flatMap((content) => extractNewsMatchBlocks(content).map(matchBlockRefs));

  const named = (kind: "player" | "team") => [
    ...tags.flatMap((tag) => (tag.kind === kind ? [tag.slug] : [])),
    ...pages.flatMap((page) => (page.section === kind ? [page.ref] : [])),
  ];

  const tournamentRefs = pages.flatMap((page) =>
    page.section === "tournaments" ? [page.ref] : [],
  );

  return {
    eventSlugs: sortedUnique(tournamentRefs.filter((ref) => !UUID_PATTERN.test(ref))),
    matchIds: sortedUnique(blocks.flatMap((block) => block.matchIds)),
    players: sortedUnique(named("player")),
    teams: sortedUnique(named("team")),
    tournamentIds: sortedUnique([
      ...tournamentRefs.filter((ref) => UUID_PATTERN.test(ref)),
      ...blocks.flatMap((block) => block.tournamentIds),
    ]),
  } satisfies NewsMentionRefs;
};
