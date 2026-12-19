import type { UiLocale } from "@sarpbc/utils";
import type careerMessages from "~~/i18n/career/en-US.json";

const CAREER_MESSAGES = {
  de: async () => await import("~~/i18n/career/de-DE.json"),
  en: async () => await import("~~/i18n/career/en-US.json"),
  es: async () => await import("~~/i18n/career/es-ES.json"),
  fr: async () => await import("~~/i18n/career/fr-FR.json"),
  pt: async () => await import("~~/i18n/career/pt-BR.json"),
} satisfies Record<UiLocale, () => Promise<{ default: typeof careerMessages }>>;

const isCareerLocale = (code: string): code is keyof typeof CAREER_MESSAGES =>
  Object.hasOwn(CAREER_MESSAGES, code);

/**
 * Loads the RL Career translations, which stay out of the site-wide locale messages.
 */
export const useCareerMessages = async () => {
  const i18n = useI18n();

  const load = async (code: string) => {
    if (!isCareerLocale(code)) {
      return;
    }

    const { default: messages } = await CAREER_MESSAGES[code]();
    i18n.mergeLocaleMessage(code, messages);
  };

  // WARNING: a locale watcher runs after the switch, so the page renders raw keys until the new locale's file arrives; this hook holds the switch until then.
  const removeHook = useNuxtApp().hook("i18n:beforeLocaleSwitch", async ({ newLocale }) => {
    await load(newLocale);
  });

  onScopeDispose(removeHook);

  await load(i18n.locale.value);
};
