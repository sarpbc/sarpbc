import type { Ranking } from "@sarpbc/types";

export const getRanking = async () => {
  const { entries } = await apiFetch<Ranking>("/ranking");

  return entries;
};
