import type { OnThisDayFact, OnThisDayFactInput } from "@sarpbc/types";

export const getOnThisDayFacts = async () =>
  await unwrap(apiFetch<{ facts: OnThisDayFact[] }>("/on-this-day-facts"), "facts");

export const createOnThisDayFact = async (input: OnThisDayFactInput) =>
  await unwrap(
    apiFetch<{ fact: OnThisDayFact }>("/on-this-day-facts", {
      body: input,
      method: "POST",
    }),
    "fact",
  );

export const updateOnThisDayFact = async (id: string, input: OnThisDayFactInput) =>
  await unwrap(
    apiFetch<{ fact: OnThisDayFact }>(`/on-this-day-facts/${id}`, {
      body: input,
      method: "PATCH",
    }),
    "fact",
  );

export const deleteOnThisDayFact = async (id: string) => {
  await apiFetch(`/on-this-day-facts/${id}`, { method: "DELETE" });
};
