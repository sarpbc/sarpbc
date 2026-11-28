import type { NewsNoteInput } from "@sarpbc/types";
import { NEWS_NOTE_BODY_MAX_LENGTH, NEWS_NOTE_QUOTE_MAX_LENGTH } from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

const requiredText = (value: string, label: string, maxLength: number) => {
  const text = value.trim();

  if (!text || text.length > maxLength) {
    throw new InvalidInputError(`The ${label} has between 1 and ${maxLength} characters.`);
  }

  return text;
};

export const parseNewsNote = (input: NewsNoteInput) =>
  ({
    body: requiredText(input.body, "note", NEWS_NOTE_BODY_MAX_LENGTH),
    locale: input.locale,
    quote: requiredText(input.quote, "quoted passage", NEWS_NOTE_QUOTE_MAX_LENGTH),
  }) satisfies NewsNoteInput;
