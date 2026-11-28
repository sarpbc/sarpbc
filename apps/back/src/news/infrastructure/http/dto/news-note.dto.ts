import { z } from "zod";
import { NEWS_NOTE_LOCALES } from "@sarpbc/types";
import { NEWS_NOTE_BODY_MAX_LENGTH, NEWS_NOTE_QUOTE_MAX_LENGTH } from "@sarpbc/utils";

export const CreateNewsNoteDto = z.strictObject({
  body: z.string().trim().min(1).max(NEWS_NOTE_BODY_MAX_LENGTH),
  locale: z.enum(NEWS_NOTE_LOCALES),
  quote: z.string().trim().min(1).max(NEWS_NOTE_QUOTE_MAX_LENGTH),
});

export type CreateNewsNoteInput = z.infer<typeof CreateNewsNoteDto>;

export const ResolveNewsNoteDto = z.strictObject({ resolved: z.boolean() });

export type ResolveNewsNoteInput = z.infer<typeof ResolveNewsNoteDto>;
