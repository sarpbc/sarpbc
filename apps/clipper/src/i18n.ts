import { createI18n } from "vue-i18n";

import de from "../i18n/locales/de-DE.json";
import en from "../i18n/locales/en-US.json";
import es from "../i18n/locales/es-ES.json";
import fr from "../i18n/locales/fr-FR.json";
import pt from "../i18n/locales/pt-BR.json";

export const LOCALES = [
  { code: "en-US", label: "English" },
  { code: "fr-FR", label: "Français" },
  { code: "pt-BR", label: "Português" },
  { code: "es-ES", label: "Español" },
  { code: "de-DE", label: "Deutsch" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

const STORAGE_KEY = "clipper-locale";

export const isLocale = (code: string): code is Locale =>
  LOCALES.some((locale) => locale.code === code);

const preferredLocale = () => {
  const stored = localStorage.getItem(STORAGE_KEY);

  if (stored !== null && isLocale(stored)) {
    return stored;
  }

  const language = navigator.language.slice(0, 2);

  return LOCALES.find((locale) => locale.code.startsWith(language))?.code ?? "en-US";
};

const short = { dateStyle: "medium", timeStyle: "short" } as const;

export const i18n = createI18n({
  datetimeFormats: {
    "de-DE": { short },
    "en-US": { short },
    "es-ES": { short },
    "fr-FR": { short },
    "pt-BR": { short },
  },
  fallbackLocale: "en-US",
  legacy: false,
  locale: preferredLocale(),
  messages: { "de-DE": de, "en-US": en, "es-ES": es, "fr-FR": fr, "pt-BR": pt },
});

export const setLocale = (locale: Locale) => {
  i18n.global.locale.value = locale;
  localStorage.setItem(STORAGE_KEY, locale);
  document.documentElement.lang = locale;
};
