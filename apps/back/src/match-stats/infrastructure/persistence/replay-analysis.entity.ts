import type { ReplayAnalysisStatus } from "@sarpbc/types";
import type { MatchGameReplay } from "./match-game-replay.entity";

export class ReplayAnalysis {
  id!: string;
  replay!: MatchGameReplay;
  status!: ReplayAnalysisStatus;
  attempts!: number;
  leaseId: string | null = null;
  leaseExpiresAt: Date | null = null;
  availableAt!: Date;
  queuedAt!: Date;
  finishedAt: Date | null = null;
  parserVersion: number | null = null;
  fileStored!: boolean;
  fileSize: number | null = null;
  durationSeconds: number | null = null;
  error: string | null = null;
}
