import { replaceNewsEntityTagsWithLabels } from "./news-entity-tag";
import { stripNewsMatchTags } from "./news-match-block";
import { stripNewsTweetTags } from "./news-tweet-tag";
import { cutOnWord, isNonEmptyString } from "./text";

const NEWS_EXCERPT_MAX_LENGTH = 120;
const NEWS_SEO_DESCRIPTION_MAX_LENGTH = 155;

export const newsContentToPlainText = (content: string) => {
  const withLabels = replaceNewsEntityTagsWithLabels(
    stripNewsMatchTags(stripNewsTweetTags(content)),
  );

  return withLabels
    .replaceAll(/```[\s\S]*?```/gu, " ")
    .replaceAll(/`(?<code>[^`]+)`/gu, "$<code>")
    .replaceAll(/!\[[^\]]*\]\([^)]*\)/gu, " ")
    .replaceAll(/\[(?<text>[^\]]+)\]\([^)]*\)/gu, "$<text>")
    .replaceAll(/^#{1,6}\s+/gmu, "")
    .replaceAll(/^\s*>\s?/gmu, "")
    .replaceAll(/^\s*[-*+]\s+/gmu, "")
    .replaceAll(/^\s*\d+\.\s+/gmu, "")
    .replaceAll("|", " ")
    .replaceAll(/[*_~]+/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim();
};

export const excerptFromNewsContent = (content: string) => {
  const plain = newsContentToPlainText(content);

  if (plain.length <= NEWS_EXCERPT_MAX_LENGTH) {
    return plain;
  }

  return `${plain.slice(0, NEWS_EXCERPT_MAX_LENGTH).trimEnd()}…`;
};

export const newsSeoDescription = (content: string, override?: string | null) =>
  cutOnWord(
    isNonEmptyString(override) ? override.trim() : newsContentToPlainText(content),
    NEWS_SEO_DESCRIPTION_MAX_LENGTH,
  );
