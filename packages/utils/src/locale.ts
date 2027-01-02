/** Interface locales of the public site, as route prefixes. The first is the default, served without a prefix. */
export const UI_LOCALES = ["en", "fr", "pt", "es", "de"] as const;

export type UiLocale = (typeof UI_LOCALES)[number];

/** Locales that editorial content (news, about, legal, on-this-day facts) is written in. */
export const CONTENT_LOCALES = ["en", "fr"] as const satisfies readonly UiLocale[];

export type ContentLocale = (typeof CONTENT_LOCALES)[number];

const uiLocales: readonly string[] = UI_LOCALES;

const isUiLocale = (code: string): code is UiLocale => uiLocales.includes(code);

export const parseLocale = (raw?: string | null) =>
  raw?.trim().toLowerCase().startsWith("fr") === true ? "fr-FR" : "en-US";

export const uiLocale = (raw?: string | null) => {
  const code = raw?.trim().slice(0, 2).toLowerCase() ?? "";

  return isUiLocale(code) ? code : "en";
};

export const contentLocale = (raw?: string | null) => (parseLocale(raw) === "fr-FR" ? "fr" : "en");
