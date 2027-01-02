import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

interface NewsTitles {
  title: string;
  titleFr: string | null;
}

interface NewsEnglishFields {
  title: string;
  content: string;
}

export const draftTitle = ({ title, titleFr }: NewsTitles) =>
  title.trim() === "" ? (titleFr?.trim() ?? "") : title.trim();

export const assertNewsHasTitle = (article: NewsTitles) => {
  if (draftTitle(article) === "") {
    throw new InvalidInputError("Enter a title in English or French.");
  }
};

export const assertNewsPublishable = ({ title, content }: NewsEnglishFields) => {
  if (title.trim() === "" || content.trim() === "") {
    throw new InvalidInputError(
      "Add the English title and body before publishing. Every language without a complete translation shows the English version.",
    );
  }
};
