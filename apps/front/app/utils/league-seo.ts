import { isNonEmptyDateInput, isNonEmptyString } from "@sarpbc/utils";

const LEAGUE_SEO_KEYS = {
  "rl-coupe-de-france-slash": "coupeDeFrance",
} as const;

type LeagueSlug = keyof typeof LEAGUE_SEO_KEYS;

const isLeagueSlug = (slug: string): slug is LeagueSlug => Object.hasOwn(LEAGUE_SEO_KEYS, slug);

/**
 * The `page.tournaments.leagueSeo` copy and year for a league whose fans search another
 * name than the event's, or null when the generic tournament copy applies.
 */
export const leagueSeo = (
  league: { slug: string | null } | null | undefined,
  beginAt: Date | string | null | undefined,
) => {
  const slug = league?.slug;

  if (!isNonEmptyString(slug) || !isLeagueSlug(slug) || !isNonEmptyDateInput(beginAt)) {
    return null;
  }

  return {
    key: `page.tournaments.leagueSeo.${LEAGUE_SEO_KEYS[slug]}`,
    year: new Date(beginAt).getUTCFullYear(),
  };
};
