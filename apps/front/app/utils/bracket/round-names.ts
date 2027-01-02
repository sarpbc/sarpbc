const UPPER = /\b(?:upper|winners?)\b/u;
const LOWER = /\b(?:lower|losers?)\b/u;
const FINALS = /\b(?:grand finals?|semi-?finals?)\b/u;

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
