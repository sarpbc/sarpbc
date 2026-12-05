export const SEARCH_TYPES = ["player", "team", "tournament", "event", "all"] as const;

export type SearchType = (typeof SEARCH_TYPES)[number];
