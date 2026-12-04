import { z } from "zod";
import type { NewsNoteService } from "../../../news/application/news-note.service";
import {
  CreateNewsNoteDto,
  ResolveNewsNoteDto,
} from "../../../news/infrastructure/http/dto/news-note.dto";
import { defineTool } from "../define-tool";
import { adminNewsEditUrl } from "../urls";
import { describeFields } from "./tool-input";

export interface NewsNoteToolServices {
  newsNoteService: Pick<NewsNoteService, "list" | "create" | "setResolved" | "remove">;
}

const slugField = z
  .string()
  .min(1)
  .describe("Article slug from list_news_articles or get_news_article.");

const noteIdField = z.uuid().describe("Review note UUID from list_news_notes.");

export const newsNoteTools = ({ newsNoteService }: NewsNoteToolServices) => [
  defineTool({
    description:
      "List the staff review notes on a news article, including resolved ones. Each note quotes a passage of the English (en) or French (fr) body and gives its feedback. Read the notes before revising an article with update_news_article.",
    handler: async ({ slug }) => ({
      adminEditUrl: adminNewsEditUrl(slug),
      notes: await newsNoteService.list(slug),
    }),
    input: { slug: slugField },
    name: "list_news_notes",
    permission: "news.manage",
  }),

  defineTool({
    description:
      "Leave review feedback on a news article as a note anchored on a passage, the way staff comment in the admin editor. Use one note per issue: sourcing, tone, accuracy, French phrasing, tags. The note is signed by the token owner and does not change the article.",
    handler: async ({ slug, ...input }, user) => {
      const note = await newsNoteService.create(slug, user.id, input);

      return { entityId: note.id, result: { adminEditUrl: adminNewsEditUrl(slug), note } };
    },
    input: {
      slug: slugField,
      ...describeFields(CreateNewsNoteDto.shape, {
        body: "The feedback: what is wrong and what to change.",
        locale: "Body the note is about: en for the English body, fr for the French body.",
        quote:
          "Passage the note is about, copied verbatim from that body as readers see it: within one paragraph and without markdown or tag syntax. The admin editor highlights it when it still appears.",
      }),
    },
    name: "add_news_note",
    permission: "news.manage",
    write: true,
  }),

  defineTool({
    description:
      "Mark a review note as resolved once the article addresses it, or reopen it with resolved false.",
    handler: async ({ id, resolved }) => {
      const note = await newsNoteService.setResolved(id, resolved);

      return { entityId: note.id, result: { note } };
    },
    input: {
      id: noteIdField,
      ...describeFields(ResolveNewsNoteDto.shape, {
        resolved: "true to resolve the note, false to reopen it.",
      }),
    },
    name: "resolve_news_note",
    permission: "news.manage",
    write: true,
  }),

  defineTool({
    description:
      "Delete a review note left by mistake. Only the note's author can delete it; resolve a note instead once it is addressed.",
    handler: async ({ id }, user) => {
      await newsNoteService.remove(id, user.id);

      return { entityId: id, result: { deleted: id } };
    },
    input: { id: noteIdField },
    name: "delete_news_note",
    permission: "news.manage",
    write: true,
  }),
];
