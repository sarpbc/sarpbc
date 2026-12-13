import type { BracketLinkType, ParticipantRef, TeamSummary } from "@sarpbc/types";
import type { MatchResult } from "~/types/matches";

export type BracketZone = "upper" | "lower" | "final";

export interface BracketFeeder {
  matchName: string;
  candidates: [string, string] | undefined;
  type: BracketLinkType;
}

export interface BracketLayoutMatch {
  matchId: string;
  publicId: number;
  slug: string;
  column: number;
  row: number;
  zone?: BracketZone;
  name: string;
  participantA?: ParticipantRef<TeamSummary>;
  participantB?: ParticipantRef<TeamSummary>;
  participantAId?: string;
  participantBId?: string;
  feederA?: BracketFeeder;
  feederB?: BracketFeeder;
  results?: MatchResult[];
  winnerParticipantId: string | null;
  forfeitedBy: string | null;
  beginAt: Date | string | null;
  endAt: Date | string | null;
  status: string | null;
}

export interface BracketConnector {
  fromMatchId: string;
  toMatchId: string;
  linkType: "winner" | "loser";
  targetSlot: "a" | "b";
}

export interface BracketSectionLayout {
  matches: BracketLayoutMatch[];
  connectors: BracketConnector[];
  columnCount: number;
  height: number;
}
