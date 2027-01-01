import { EntityManager } from "@mikro-orm/postgresql";
import type { RosterTransaction, RosterWriteScope } from "../../application/ports";
import { MikroPlayerStore } from "./player.store";
import { MikroTeamStore } from "./team.store";
import { MikroContractStore } from "./contract.store";
import { MikroPhotoStore } from "./photo.store";
import type { RosterChangedPublisher } from "../roster-changed.publisher";

export const writeScope = (tx: EntityManager) => ({
  contracts: new MikroContractStore(tx),
  photos: new MikroPhotoStore(tx),
  players: new MikroPlayerStore(tx, true),
  teams: new MikroTeamStore(tx),
});

export class MikroRosterTransaction implements RosterTransaction {
  constructor(
    private readonly em: EntityManager,
    private readonly changed: Pick<RosterChangedPublisher, "publish">,
  ) {}
  async run<T>(work: (scope: RosterWriteScope) => Promise<T>) {
    const result = await this.em.transactional(async (tx) => {
      const written = await work(writeScope(tx));
      await tx.flush();

      return written;
    });

    await this.changed.publish();

    return result;
  }
}
