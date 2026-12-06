import type { CircuitStandings, CircuitSummary } from "@sarpbc/types";

export const getCircuits = async () => {
  const { circuits } = await apiFetch<{ circuits: CircuitSummary[] }>("/circuits");

  return circuits;
};

export const getCircuitStandings = async (slug: string) =>
  await nullOnNotFound(
    apiFetch<CircuitStandings>(`/circuits/${encodeURIComponent(slug)}/standings`),
  );
