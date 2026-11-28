import type { NewsNote, NewsNoteInput } from "@sarpbc/types";

export const listNewsNotes = async (slug: string) => {
  const { notes } = await apiFetch<{ notes: NewsNote[] }>(`/news/admin/${slug}/notes`, {
    method: "GET",
  });

  return notes;
};

export const createNewsNote = async (slug: string, body: NewsNoteInput) => {
  const { note } = await apiFetch<{ note: NewsNote }>(`/news/admin/${slug}/notes`, {
    body,
    method: "POST",
  });

  return note;
};

export const setNewsNoteResolved = async (id: string, resolved: boolean) => {
  const { note } = await apiFetch<{ note: NewsNote }>(`/news/admin/notes/${id}`, {
    body: { resolved },
    method: "PATCH",
  });

  return note;
};

export const deleteNewsNote = async (id: string) => {
  await apiFetch(`/news/admin/notes/${id}`, { method: "DELETE" });
};

export const useNewsNotes = (slug: MaybeRefOrGetter<string>) => {
  const { t } = useI18n();
  const reportError = useReportError();

  const {
    data: notes,
    error,
    pending,
    refresh,
  } = useAsyncData(
    () => `admin-news-notes-${toValue(slug)}`,
    async () => await listNewsNotes(toValue(slug)),
    { default: () => [] },
  );

  const replace = (note: NewsNote) => {
    notes.value = notes.value.map((current) => (current.id === note.id ? note : current));
  };

  const add = async (input: NewsNoteInput) => {
    try {
      const note = await createNewsNote(toValue(slug), input);
      notes.value = [...notes.value, note];

      return note;
    } catch (error_) {
      reportError(error_, t("page.news.notes.addFailed"));

      return null;
    }
  };

  const resolve = async (id: string, resolved: boolean) => {
    try {
      replace(await setNewsNoteResolved(id, resolved));
    } catch (error_) {
      reportError(error_, t("page.news.notes.resolveFailed"));
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteNewsNote(id);
      notes.value = notes.value.filter((note) => note.id !== id);
    } catch (error_) {
      reportError(error_, t("page.news.notes.deleteFailed"));
    }
  };

  return { add, error, notes, pending, refresh, remove, resolve };
};
