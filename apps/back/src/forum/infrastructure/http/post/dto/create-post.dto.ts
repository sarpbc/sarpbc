import { SUPPORTED_LOCALES } from "@sarpbc/types";
import { z } from "zod";
import { POST_CONTENT_MAX_LENGTH, POST_TITLE_MAX_LENGTH } from "../../../../domain/forum.constants";

export const CreatePostDto = z.strictObject({
  content: z.string().min(1).max(POST_CONTENT_MAX_LENGTH),
  id: z.uuidv4(),
  title: z.string().min(1).max(POST_TITLE_MAX_LENGTH),
  topicId: z.uuid(),
  translations: z
    .array(
      z.strictObject({
        content: z.string().min(1).max(POST_CONTENT_MAX_LENGTH),
        locale: z.enum(SUPPORTED_LOCALES),
        title: z.string().min(1).max(POST_TITLE_MAX_LENGTH),
      }),
    )
    .refine(
      (translations) =>
        new Set(translations.map(({ locale }) => locale)).size === translations.length,
      "A post has one translation per locale.",
    )
    .optional(),
});

export type CreatePostInput = z.infer<typeof CreatePostDto>;
