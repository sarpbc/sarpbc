export type BracketSection = "upper" | "lower" | "finals";

const UPPER = /\b(?:upper|winners?)\b/u;
const LOWER = /\b(?:lower|losers?)\b/u;
const FINALS = /\b(?:grand finals?|semi-?finals?)\b/u;

/** Reads the bracket section from a round name such as "Upper Round 1 · Match 3" or "Lower Bracket Final". */
export const getBracketSectionFromName = (name: string | undefined) => {
  const normalized = name?.trim().toLowerCase() ?? "";

  if (UPPER.test(normalized)) {
    return "upper";
  }

  if (LOWER.test(normalized)) {
    return "lower";
  }

  if (FINALS.test(normalized)) {
    return "finals";
  }

  return null;
};
