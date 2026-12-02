import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

interface NewsTitles {
  title: string;
  titleFr: string | null;
}

interface NewsEnglishFields {
  title: string;
  content: string;
}

/** Returns the title that names a draft: English first, French while English is missing. */
export const draftTitle = ({ title, titleFr }: NewsTitles) =>
  title.trim() === "" ? (titleFr?.trim() ?? "") : title.trim();

/** Rejects an article without a title in any locale. */
export const assertNewsHasTitle = (article: NewsTitles) => {
  if (draftTitle(article) === "") {
    throw new InvalidInputError("Enter a title in English or French.");
  }
};

/** Rejects a public article without the English version every other locale falls back to. */
export const assertNewsPublishable = ({ title, content }: NewsEnglishFields) => {
  if (title.trim() === "" || content.trim() === "") {
    throw new InvalidInputError(
      "Add the English title and body before publishing. Every language without a complete translation shows the English version.",
    );
  }
};
