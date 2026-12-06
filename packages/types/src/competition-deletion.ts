/** What deleting a stage or an event removes. Players, teams, contracts and leagues are kept. */
export interface CompetitionDeletionSummary {
  /** 1 when the event goes too: always for an event, for a stage when it is the event's last one. */
  events: number;
  stages: number;
  matches: number;
  games: number;
  replays: number;
  /** Per-player game stat rows of those replays. */
  gameStats: number;
  /** Match lineup rows. */
  lineups: number;
  participants: number;
  prizes: number;
  awards: number;
  /** Events, stages and matches that carry a stream list. */
  streams: number;
  /** Events and matches that carry a viewership. */
  viewerships: number;
  picks: number;
  comments: number;
  statsImports: number;
  circuitEntries: number;
}

export interface CompetitionDeletionPreview {
  name: string;
  /** The PandaScore sync will not import the deleted stages or event again. */
  excludedFromSync: boolean;
  summary: CompetitionDeletionSummary;
}

export const PANDASCORE_EXCLUSION_KINDS = ["tournament", "serie"] as const;

export type PandascoreExclusionKind = (typeof PANDASCORE_EXCLUSION_KINDS)[number];

/** A PandaScore tournament or serie staff deleted, which the sync no longer imports. */
export interface PandascoreExclusion {
  kind: PandascoreExclusionKind;
  pandascoreId: number;
  name: string;
  excludedBy: { id: string; name: string } | null;
  createdAt: string;
}
