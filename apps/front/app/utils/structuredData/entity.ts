import { isNonEmptyString } from "@sarpbc/utils";
import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { resolveSiteUrl } from "~/utils/site-url";
import { compactJsonLd, SCHEMA_ORG } from "./json-ld";
import type { JsonLdNode } from "./json-ld";

const ROCKET_LEAGUE_SPORT = "Rocket League";

interface LinkedEntity {
  name: string;
  /** Localized site path. */
  path: string;
}

interface ListItemLd extends JsonLdNode {
  "@type": "ListItem";
  position: number;
  name: string;
  item: string;
}

interface BreadcrumbListLd extends JsonLdNode {
  "@type": "BreadcrumbList";
  itemListElement: ListItemLd[];
}

interface MemberLd extends JsonLdNode {
  "@type": "Person" | "SportsTeam";
  name: string;
  url: string;
}

interface PersonLd extends JsonLdNode {
  "@type": "Person";
  name: string;
  url: string;
  alternateName?: string;
  image?: string;
  jobTitle?: string;
  nationality?: { "@type": "Country"; name: string };
  affiliation?: MemberLd;
}

interface SportsTeamLd extends JsonLdNode {
  "@type": "SportsTeam";
  name: string;
  url: string;
  sport: string;
  logo?: string;
  athlete?: MemberLd[];
}

const siteUrl = (path: string) => `${SITE_ORIGIN}${path}`;

const optional = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return isNonEmptyString(trimmed) ? trimmed : undefined;
};

const member = (type: MemberLd["@type"], entity: LinkedEntity) =>
  compactJsonLd<MemberLd>({ "@type": type, name: entity.name, url: siteUrl(entity.path) });

/** Breadcrumb trail from the home page to the current page, each item a localized site path. */
export const buildBreadcrumbList = (items: readonly LinkedEntity[]) =>
  compactJsonLd<BreadcrumbListLd>({
    "@context": SCHEMA_ORG,
    "@type": "BreadcrumbList",
    itemListElement: items.map((entry, index) =>
      compactJsonLd<ListItemLd>({
        "@type": "ListItem",
        item: siteUrl(entry.path),
        name: entry.name,
        position: index + 1,
      }),
    ),
  });

export interface BuildPersonInput extends LinkedEntity {
  realName?: string;
  imageUrl?: string | null;
  role?: string;
  nationality?: string;
  team?: LinkedEntity;
}

/** A player or staff member, with their current team when they have one. */
export const buildPerson = (person: BuildPersonInput) =>
  compactJsonLd<PersonLd>({
    "@context": SCHEMA_ORG,
    "@type": "Person",
    affiliation: person.team ? member("SportsTeam", person.team) : undefined,
    alternateName: optional(person.realName),
    image: resolveSiteUrl(person.imageUrl),
    jobTitle: optional(person.role),
    name: person.name,
    nationality: isNonEmptyString(person.nationality)
      ? { "@type": "Country", name: person.nationality }
      : undefined,
    url: siteUrl(person.path),
  });

export interface BuildSportsTeamInput extends LinkedEntity {
  logoUrl?: string | null;
  players: readonly LinkedEntity[];
}

/** A team with its active roster. */
export const buildSportsTeam = (team: BuildSportsTeamInput) =>
  compactJsonLd<SportsTeamLd>({
    "@context": SCHEMA_ORG,
    "@type": "SportsTeam",
    athlete:
      team.players.length > 0 ? team.players.map((player) => member("Person", player)) : undefined,
    logo: resolveSiteUrl(team.logoUrl),
    name: team.name,
    sport: ROCKET_LEAGUE_SPORT,
    url: siteUrl(team.path),
  });
