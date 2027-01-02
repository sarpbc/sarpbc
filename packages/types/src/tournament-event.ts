import type { TournamentDetail, TournamentListItem } from "./competition";
import type { League } from "./league";

export interface TournamentEventRef {
  id: string;
  slug: string;
  name: string;
}

export interface TournamentEvent<Stage> extends TournamentEventRef {
  league: League | null;
  logoUrl: string | null;
  prizepool: string | null;
  type: string | null;
  beginAt: string | null;
  endAt: string | null;
  sourceUrl: string | null;
  stages: Stage[];
}

export type TournamentEventSummary = Omit<TournamentEvent<never>, "stages">;

export type TournamentEventDetail = TournamentEvent<TournamentDetail>;

export interface ManualEvent extends TournamentEvent<TournamentListItem> {
  synced: boolean;
}

export interface EventInput {
  name?: string;
  slug?: string;
  leagueId?: string | null;
  sourceUrl?: string | null;
}

export type TournamentTab = "overview" | "matches" | "stats";

export type TournamentPathResponse =
  | { kind: "event"; event: TournamentEventDetail }
  | { kind: "stage"; tournament: TournamentDetail; tab: TournamentTab };
