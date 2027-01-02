export interface CompetitionDeletionSummary {
  events: number;
  stages: number;
  matches: number;
  games: number;
  replays: number;
  gameStats: number;
  lineups: number;
  participants: number;
  prizes: number;
  awards: number;
  streams: number;
  picks: number;
  comments: number;
  statsImports: number;
}

export interface CompetitionDeletionPreview {
  name: string;
  excludedFromSync: boolean;
  summary: CompetitionDeletionSummary;
}

export const PANDASCORE_EXCLUSION_KINDS = ["tournament", "serie"] as const;

export type PandascoreExclusionKind = (typeof PANDASCORE_EXCLUSION_KINDS)[number];

export interface PandascoreExclusion {
  kind: PandascoreExclusionKind;
  pandascoreId: number;
  name: string;
  excludedBy: { id: string; name: string } | null;
  createdAt: string;
}
