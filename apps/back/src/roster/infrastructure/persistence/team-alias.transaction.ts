import { EntityManager } from "@mikro-orm/postgresql";
import type { TeamAliasTransaction, TeamAliasWriteScope } from "../../application/ports";
import { MikroTeamStore } from "./team.store";
import { MikroTeamAliasStore } from "./team-alias.store";
import type { RosterChangedPublisher } from "../roster-changed.publisher";

export class MikroTeamAliasTransaction implements TeamAliasTransaction {
  constructor(
    private readonly em: EntityManager,
    private readonly changed: Pick<RosterChangedPublisher, "publish">,
  ) {}
  async run<T>(work: (scope: TeamAliasWriteScope) => Promise<T>) {
    const result = await this.em.transactional(async (tx) => {
      const written = await work({
        aliases: new MikroTeamAliasStore(tx),
        teams: new MikroTeamStore(tx),
      });

      await tx.flush();

      return written;
    });

    await this.changed.publish();

    return result;
  }
}
