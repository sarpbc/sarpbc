import type {
  Ranking,
  RankingCategory,
  RankingCategoryInput,
  RankingEvent,
  RankingSettings,
} from "@sarpbc/types";

export const getRankingPreview = async () =>
  await unwrap(apiFetch<Ranking>("/ranking", { cache: "no-store" }), "entries");

export const getRankingSettings = async () =>
  await unwrap(apiFetch<{ settings: RankingSettings }>("/ranking-weights/settings"), "settings");

export const updateRankingSettings = async (settings: RankingSettings) => {
  await apiFetch("/ranking-weights/settings", { body: settings, method: "PUT" });
};

export const getRankingCategories = async () =>
  await unwrap(
    apiFetch<{ categories: RankingCategory[] }>("/ranking-weights/categories"),
    "categories",
  );

export const createRankingCategory = async (input: RankingCategoryInput) => {
  await apiFetch("/ranking-weights/categories", { body: input, method: "POST" });
};

export const updateRankingCategory = async (id: string, input: RankingCategoryInput) => {
  await apiFetch(`/ranking-weights/categories/${id}`, { body: input, method: "PATCH" });
};

export const deleteRankingCategory = async (id: string) => {
  await apiFetch(`/ranking-weights/categories/${id}`, { method: "DELETE" });
};

export const getRankingEvents = async () =>
  await unwrap(apiFetch<{ events: RankingEvent[] }>("/ranking-weights/events"), "events");

export const classifyRankingEvent = async (id: string, categoryId: string | null) => {
  await apiFetch(`/ranking-weights/events/${id}`, { body: { categoryId }, method: "PUT" });
};
