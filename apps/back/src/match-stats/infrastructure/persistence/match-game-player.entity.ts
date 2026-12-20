import type { Player } from "../../../roster/infrastructure/roster-persistence";
import type { Side } from "../../domain/replay-matching";
import type { MatchGameReplay } from "./match-game-replay.entity";

export class MatchGamePlayer {
  id!: string;
  replay!: MatchGameReplay;
  side!: Side;
  player: Player | null = null;
  name!: string;
  platform!: string;
  platformId: string | null = null;
  goals!: number;
  assists!: number;
  saves!: number;
  shots!: number;
  demolitions!: number;
  secondsPlayed: number | null = null;
  score: number | null = null;
  touches: number | null = null;
  aerialTouches: number | null = null;
  kickoffFirstTouches: number | null = null;
  possessionSeconds: number | null = null;
  averageBoost: number | null = null;
  secondsZeroBoost: number | null = null;
  bigPads: number | null = null;
  smallPads: number | null = null;
  stolenBigPads: number | null = null;
  averageSpeed: number | null = null;
  secondsSupersonic: number | null = null;
  secondsInAir: number | null = null;
  secondsDefensiveThird: number | null = null;
  secondsOffensiveThird: number | null = null;
  secondsBehindBall: number | null = null;
  secondsLastDefender: number | null = null;
  demolitionsTaken: number | null = null;
  heatmap: number[] | null = null;
}
