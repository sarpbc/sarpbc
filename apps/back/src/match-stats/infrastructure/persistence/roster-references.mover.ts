import type { EntityManager } from "@mikro-orm/postgresql";
import type { RosterReferenceMover } from "../../../roster/application/ports";
import { MatchGamePlayer } from "./match-game-player.entity";
import { PlayerPlatformLink } from "./player-platform-link.entity";

export class MatchStatsRosterReferences implements RosterReferenceMover {
  constructor(private readonly em: EntityManager) {}

  async movePlayer(from: string, to: string) {
    await this.em.nativeUpdate(MatchGamePlayer, { player: from }, { player: to });
    await this.em.nativeUpdate(PlayerPlatformLink, { player: from }, { player: to });
  }

  async moveTeam() {
    await Promise.resolve();
  }
}
