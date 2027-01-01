import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ROSTER_CHANGED } from "../../roster/domain/roster-changed";
import { COMPETITION_CHANGED } from "../../tournament/domain/competition-changed";
import { CachedRankingRead } from "./cache/cached-ranking.read";

@Injectable()
export class RankingCacheListener {
  constructor(private readonly ranking: CachedRankingRead) {}

  @OnEvent(ROSTER_CHANGED)
  async rosterChanged() {
    await this.ranking.invalidate();
  }

  @OnEvent(COMPETITION_CHANGED)
  async competitionChanged() {
    await this.ranking.invalidate();
  }
}
