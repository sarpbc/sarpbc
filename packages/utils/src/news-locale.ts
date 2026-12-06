import type { SupportedLocale } from "@sarpbc/types";
import { isNonEmptyString } from "./text";

interface NewsTranslationFields {
  titleFr: string | null;
  contentFr: string | null;
}

type NewsLocalizableFields = {
  title: string;
  content: string;
} & NewsTranslationFields;

export const hasFrenchTranslation = (
  article: NewsTranslationFields,
): article is { titleFr: string; contentFr: string } =>
  isNonEmptyString(article.titleFr?.trim()) && isNonEmptyString(article.contentFr?.trim());

export const localizedNewsFields = (article: NewsLocalizableFields, locale: SupportedLocale) => {
  if (locale === "fr-FR" && hasFrenchTranslation(article)) {
    return { content: article.contentFr, title: article.titleFr };
  }

  return { content: article.content, title: article.title };
};
