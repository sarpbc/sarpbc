import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { RedisService } from "../../infrastructure/redis/redis.service";
import type { CompetitionCache } from "../application/ports";
import { COMPETITION_CHANGED } from "../domain/competition-changed";
import { tournamentCacheKey } from "./cache/cached-tournament.read";
import { tournamentPrizesCacheKey } from "./cache/cached-tournament-prizes.read";

@Injectable()
export class CompetitionCacheAdapter implements CompetitionCache {
  constructor(
    private readonly redis: RedisService,
    private readonly emitter: EventEmitter2,
  ) {}
  async invalidateTournament(id: string) {
    await Promise.all([
      this.redis.delete(tournamentCacheKey(id)),
      this.redis.delete(tournamentPrizesCacheKey(id)),
      this.emitter.emitAsync(COMPETITION_CHANGED),
    ]);
  }
}
