import { EntityManager } from "@mikro-orm/postgresql";
import { mapSequentially } from "../../../common/application/sequentially";
import { Player as PlayerRow } from "./player.entity";
import { Team as TeamRow } from "./team.entity";
import { TeamAlias as TeamAliasRow } from "./team-alias.entity";
import { Contract as ContractRow } from "./contract.entity";
import { PlayerPhoto as PlayerPhotoRow } from "./player-photo.entity";
import type {
  RosterMergeTransaction,
  RosterMergeWriteScope,
  RosterReferenceMover,
  TeamParticipationMerge,
} from "../../application/ports";
import { writeScope } from "./roster.transaction";
import { MikroTeamAliasStore } from "./team-alias.store";
import type { RosterChangedPublisher } from "../roster-changed.publisher";

export interface RosterMergeParticipants extends TeamParticipationMerge {
  movers: readonly RosterReferenceMover[];
}

const rosterReferences = (em: EntityManager, others: RosterMergeParticipants) => {
  const mergeOpenContracts = async (owner: "player" | "team", from: string, to: string) => {
    const shared = owner === "player" ? "team" : "player";

    const open = await em.find(
      ContractRow,
      { endDate: null, [owner]: { $in: [from, to] } },
      { disableIdentityMap: true },
    );

    const duplicates = open.filter(
      (contract) =>
        contract[owner].id === from &&
        open.some((kept) => kept[owner].id === to && kept[shared].id === contract[shared].id),
    );

    await mapSequentially(
      open.filter((contract) => contract[owner].id === to),
      async (kept) => {
        const starts = [kept, ...duplicates.filter((d) => d[shared].id === kept[shared].id)].map(
          ({ startDate }) => new Date(startDate).getTime(),
        );

        if (starts.length > 1) {
          await em.nativeUpdate(
            ContractRow,
            { id: kept.id },
            { startDate: new Date(Math.min(...starts)) },
          );
        }
      },
    );

    await em.nativeDelete(ContractRow, { id: { $in: duplicates.map(({ id }) => id) } });
  };

  return {
    foldSharedStages: async (from, to) => await others.foldSharedStages(from, to),
    matchesBetween: async (teamId, otherTeamId) => await others.matchesBetween(teamId, otherTeamId),
    movePlayer: async (from, to) => {
      // WARNING: free the unique PandaScore id before the kept player takes it in the same flush.
      await em.nativeUpdate(PlayerRow, { id: from }, { pandascoreId: null });
      await em.nativeUpdate(PlayerRow, { mergedInto: from }, { mergedInto: to });
      await mergeOpenContracts("player", from, to);
      await em.nativeUpdate(ContractRow, { player: from }, { player: to });
      await em.nativeUpdate(PlayerPhotoRow, { player: from }, { player: to });

      await mapSequentially(others.movers, async (mover) => {
        await mover.movePlayer(from, to);
      });
    },
    moveTeam: async (from, to) => {
      await em.nativeUpdate(TeamRow, { id: from }, { pandascoreId: null });
      await em.nativeUpdate(TeamRow, { mergedInto: from }, { mergedInto: to });
      await em.nativeUpdate(TeamAliasRow, { team: from }, { team: to });
      await mergeOpenContracts("team", from, to);
      await em.nativeUpdate(ContractRow, { team: from }, { team: to });
      await em.nativeUpdate(PlayerRow, { team: from }, { team: to });

      await mapSequentially(others.movers, async (mover) => {
        await mover.moveTeam(from, to);
      });
    },
  } satisfies RosterReferenceMover & TeamParticipationMerge;
};

export class MikroRosterMergeTransaction implements RosterMergeTransaction {
  constructor(
    private readonly em: EntityManager,
    private readonly participantsFor: (tx: EntityManager) => RosterMergeParticipants,
    private readonly changed: Pick<RosterChangedPublisher, "publish">,
  ) {}
  async run<T>(work: (scope: RosterMergeWriteScope) => Promise<T>) {
    const result = await this.em.transactional(async (tx) => {
      const written = await work({
        ...writeScope(tx),
        aliases: new MikroTeamAliasStore(tx),
        references: rosterReferences(tx, this.participantsFor(tx)),
      });

      await tx.flush();

      return written;
    });

    await this.changed.publish();

    return result;
  }
}
