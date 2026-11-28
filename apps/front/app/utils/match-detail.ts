import type { MatchDetailWire } from "~/types/matches";

export const matchDetailFromWire = (response: MatchDetailWire) => ({
  ...response,
  match: {
    ...response.match,
    results: response.match.results.map(({ participant, score }) => ({
      participant: participant.id,
      score,
    })),
  },
});
