import type {
  SeasonAward,
  SeasonAwardInput,
  SeasonDetail,
  SeasonInput,
  SeasonParticipant,
  SeasonParticipantInput,
  SeasonPathEntry,
  SeasonPathEntryInput,
  SeasonSummary,
} from "@sarpbc/types";

export const getSeasons = async () =>
  await unwrap(apiFetch<{ seasons: SeasonSummary[] }>("/seasons"), "seasons");

export const getSeason = async (id: string) => await apiFetch<SeasonDetail>(`/seasons/${id}`);

export const createSeason = async (input: SeasonInput) =>
  await apiFetch<SeasonDetail>("/seasons", { body: input, method: "POST" });

export const updateSeason = async (id: string, input: SeasonInput) =>
  await apiFetch<SeasonDetail>(`/seasons/${id}`, { body: input, method: "PATCH" });

export const deleteSeason = async (id: string) => {
  await apiFetch(`/seasons/${id}`, { method: "DELETE" });
};

export const createSeasonAward = async (seasonId: string, input: SeasonAwardInput) =>
  await unwrap(
    apiFetch<{ award: SeasonAward }>(`/seasons/${seasonId}/awards`, {
      body: input,
      method: "POST",
    }),
    "award",
  );

export const setSeasonAwardSource = async (awardId: string, sourceUrl: string) =>
  await unwrap(
    apiFetch<{ award: SeasonAward }>(`/seasons/awards/${awardId}/source`, {
      body: { sourceUrl },
      method: "PUT",
    }),
    "award",
  );

export const deleteSeasonAward = async (seasonId: string, awardId: string) => {
  await apiFetch(`/seasons/${seasonId}/awards/${awardId}`, { method: "DELETE" });
};

export const createSeasonParticipant = async (seasonId: string, input: SeasonParticipantInput) =>
  await unwrap(
    apiFetch<{ participant: SeasonParticipant }>(`/seasons/${seasonId}/participants`, {
      body: input,
      method: "POST",
    }),
    "participant",
  );

export const updateSeasonPathNote = async (
  seasonId: string,
  participantId: string,
  pathNote: string | null,
) =>
  await unwrap(
    apiFetch<{ participant: SeasonParticipant }>(
      `/seasons/${seasonId}/participants/${participantId}`,
      { body: { pathNote }, method: "PATCH" },
    ),
    "participant",
  );

export const deleteSeasonParticipant = async (seasonId: string, participantId: string) => {
  await apiFetch(`/seasons/${seasonId}/participants/${participantId}`, { method: "DELETE" });
};

export const createSeasonPathEntry = async (
  seasonId: string,
  participantId: string,
  input: SeasonPathEntryInput,
) =>
  await unwrap(
    apiFetch<{ entry: SeasonPathEntry }>(
      `/seasons/${seasonId}/participants/${participantId}/path`,
      { body: input, method: "POST" },
    ),
    "entry",
  );

export const deleteSeasonPathEntry = async (
  seasonId: string,
  participantId: string,
  entryId: string,
) => {
  await apiFetch(`/seasons/${seasonId}/participants/${participantId}/path/${entryId}`, {
    method: "DELETE",
  });
};
