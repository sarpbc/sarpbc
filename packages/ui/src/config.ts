import type { NuxtI18nOptions } from "@nuxtjs/i18n";
// WARNING: nuxt.config loads this file through jiti, which resolves @sarpbc/utils to its unbuilt dist in the Docker build. Import types only.
import type { UiLocale } from "@sarpbc/utils/locale";

export const DEFAULT_API_BASE = "https://api.sarpbc.org";

export const SITE_ORIGIN = "https://sarpbc.org";

export const apiPreconnectLinks = (apiBase: string) => {
  try {
    const { origin } = new URL(apiBase);

    return [
      { crossorigin: "use-credentials", href: origin, rel: "preconnect" } as const,
      { href: origin, rel: "dns-prefetch" } as const,
    ];
  } catch {
    return [];
  }
};

export const LOCALES = {
  de: { code: "de", file: "de-DE.json", language: "de", name: "Deutsch" },
  en: { code: "en", file: "en-US.json", language: "en", name: "English" },
  es: { code: "es", file: "es-ES.json", language: "es", name: "Español" },
  fr: { code: "fr", file: "fr-FR.json", language: "fr", name: "Français" },
  pt: { code: "pt", file: "pt-BR.json", language: "pt-BR", name: "Português (Brasil)" },
} as const satisfies Record<
  UiLocale,
  { code: UiLocale; file: string; language: string; name: string }
>;

const sharedI18nOptions = {
  compilation: {
    strictMessage: false,
  },
  defaultLocale: "en",
  detectBrowserLanguage: {
    cookieKey: "i18n_redirected",
    fallbackLocale: "en",
    redirectOn: "root",
    useCookie: true,
  },
  experimental: { prerenderMessages: true },
  langDir: "locales",
  strategy: "prefix_except_default",
} as const satisfies NuxtI18nOptions;

export const i18nOptions = <Code extends UiLocale>(codes: readonly Code[]) => ({
  ...sharedI18nOptions,
  locales: codes.map((code) => LOCALES[code]),
});

export const newsMdcComponentMap = (matchesComponent: string) => ({
  matches: matchesComponent,
  player: "SarpPlayerTag",
  team: "SarpTeamTag",
  tweet: "SarpTweetTag",
});
