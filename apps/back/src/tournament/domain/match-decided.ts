export const MATCH_DECIDED = "match.decided";

export interface MatchDecided {
  type: typeof MATCH_DECIDED;
  matchId: string;
}

export const matchDecided = (matchId: string) =>
  ({ matchId, type: MATCH_DECIDED }) satisfies MatchDecided;
