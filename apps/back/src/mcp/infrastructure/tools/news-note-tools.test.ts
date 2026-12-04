import { describe, expect, it, vi } from "vitest";
import type { NewsNote, NewsNoteInput, StaffRole } from "@sarpbc/types";
import { z } from "zod";
import { jsonOf } from "../../../../test/mcp-result";
import { callLog } from "./call-log.test-utils";
import type { Call } from "./call-log.test-utils";
import { newsNoteTools } from "./news-note-tools";
import type { NewsNoteToolServices } from "./news-note-tools";

const NOTE_ID = "3f1c2b4a-5d6e-4f7a-8b9c-0d1e2f3a4b5c";
const SLUG = "vatira-joins-kc";
const user = (role: StaffRole) => ({ email: "staff@test.com", id: "u1", role });

const note = {
  author: { id: "u1", userName: "editor" },
  body: "Cite the club announcement.",
  createdAt: "2026-12-01T10:00:00.000Z",
  id: NOTE_ID,
  locale: "en",
  quote: "joins Karmine Corp",
  resolvedAt: null,
} satisfies NewsNote;

const fakeNotes = () => {
  const { calls, record } = callLog();

  return {
    calls,
    create: async (slug: string, authorId: string, input: NewsNoteInput) => {
      record("create", slug, authorId, input);

      return await Promise.resolve(note);
    },
    list: async (slug: string) => {
      record("list", slug);

      return await Promise.resolve([note]);
    },
    remove: async (id: string, userId: string) => {
      record("remove", id, userId);
      await Promise.resolve();
    },
    setResolved: async (id: string, resolved: boolean) => {
      record("setResolved", id, resolved);

      return await Promise.resolve({ ...note, resolvedAt: "2026-12-02T10:00:00.000Z" });
    },
  } satisfies NewsNoteToolServices["newsNoteService"] & { calls: Call[] };
};

const toolNamed = (name: string) => {
  const newsNoteService = fakeNotes();
  const tool = newsNoteTools({ newsNoteService }).find((candidate) => candidate.name === name);

  if (!tool) {
    throw new Error(`${name} is not defined`);
  }

  return { calls: newsNoteService.calls, tool };
};

describe("news note tools", () => {
  it("lists an article's notes with the admin link to review them", async () => {
    vi.stubEnv("ADMIN_URL", "https://admin.sarpbc.test");
    const { tool, calls } = toolNamed("list_news_notes");

    const body = jsonOf(await tool.run(user("journalist"), { slug: SLUG }));

    expect(calls).toStrictEqual([{ args: [SLUG], method: "list" }]);
    expect(body).toMatchObject({
      adminEditUrl: `https://admin.sarpbc.test/news/${SLUG}`,
      notes: [{ id: NOTE_ID, quote: "joins Karmine Corp" }],
    });
  });

  it("signs a new note with the token owner", async () => {
    const { tool, calls } = toolNamed("add_news_note");
    const input = { body: note.body, locale: "fr", quote: note.quote };

    const result = await tool.run(user("journalist"), { ...input, slug: SLUG });

    expect(calls).toStrictEqual([{ args: [SLUG, "u1", input], method: "create" }]);
    expect(jsonOf(result)).toMatchObject({ note: { id: NOTE_ID } });
  });

  it("rejects a note without a quoted passage or on another locale", () => {
    const schema = z.object(toolNamed("add_news_note").tool.inputSchema);
    const input = { body: note.body, locale: "en", quote: note.quote, slug: SLUG };

    expect(schema.safeParse(input).success).toBe(true);
    expect(schema.safeParse({ ...input, quote: "   " }).success).toBe(false);
    expect(schema.safeParse({ ...input, locale: "pt" }).success).toBe(false);
  });

  it("resolves and deletes notes on behalf of the token owner", async () => {
    const resolve = toolNamed("resolve_news_note");
    const remove = toolNamed("delete_news_note");

    const resolved = await resolve.tool.run(user("journalist"), { id: NOTE_ID, resolved: true });
    await remove.tool.run(user("journalist"), { id: NOTE_ID });

    expect(jsonOf(resolved)).toMatchObject({ note: { resolvedAt: "2026-12-02T10:00:00.000Z" } });
    expect(resolve.calls).toStrictEqual([{ args: [NOTE_ID, true], method: "setResolved" }]);
    expect(remove.calls).toStrictEqual([{ args: [NOTE_ID, "u1"], method: "remove" }]);
  });

  it("requires news.manage", async () => {
    const { tool, calls } = toolNamed("add_news_note");

    const result = await tool.run(user("moderator"), {
      body: note.body,
      locale: "en",
      quote: note.quote,
      slug: SLUG,
    });

    expect(result.isError).toBe(true);
    expect(calls).toStrictEqual([]);
  });
});
