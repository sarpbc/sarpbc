import { UI_LOCALES } from "./locale";
import type { UiLocale } from "./locale";

export const matchPath = (publicId: number, slug: string) => `/matches/${publicId}/${slug}`;

export const forumPostPath = (publicId: number, slug: string) => `/forum/post/${publicId}/${slug}`;

export const staffPath = (slug: string) => `/staff/${slug}`;

export const playerPath = (slug: string) => `/player/${slug}`;

export const playerStatsPath = (slug: string) => `/stats/players/${slug}`;

export const teamPath = (slug: string) => `/team/${slug}`;

export const teamRosterPath = (slug: string) => `${teamPath(slug)}/roster`;

export const newsPath = (slug: string) => `/news/${slug}`;

export const NEWS_INDEX_PATH = "/news";

export const newsIndexPath = (page: number) =>
  page <= 1 ? NEWS_INDEX_PATH : `${NEWS_INDEX_PATH}/page/${page}`;

export const newsWeekPath = (weekId: string) => `/news/week/${weekId}`;

export const tournamentEventPath = (eventSlug: string) => `/tournaments/${eventSlug}`;

export const tournamentStagePath = (eventSlug: string, stageSlug: string) =>
  `/tournaments/${eventSlug}/${stageSlug}`;

export const stageMatchesPath = (eventSlug: string, stageSlug: string) =>
  `${tournamentStagePath(eventSlug, stageSlug)}/matches`;

export const stageStatsPath = (eventSlug: string, stageSlug: string) =>
  `${tournamentStagePath(eventSlug, stageSlug)}/stats`;

export const countryPath = (code: string) => `/countries/${code.toLowerCase()}`;

const [DEFAULT_UI_LOCALE, ...PREFIXED_UI_LOCALES] = UI_LOCALES;

const LOCALE_PREFIX = new RegExp(`^/(?:${PREFIXED_UI_LOCALES.join("|")})(?=/|$)`, "u");

export const localizedPath = (path: string, locale: UiLocale) =>
  locale === DEFAULT_UI_LOCALE ? path : `/${locale}${path === "/" ? "" : path}`;

export const unlocalizedPath = (path: string) => path.replace(LOCALE_PREFIX, "") || "/";
