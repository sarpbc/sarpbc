import { EntityManager } from "@mikro-orm/postgresql";
import { RosterSyncWriter } from "../../../roster/infrastructure/roster-persistence";
import { replyDeletion } from "../../../reply/infrastructure/composition";
import { pandascoreLinkProposals } from "../../../roster-proposal/infrastructure/composition";
import type { CompetitionTransaction, CompetitionWriteScope } from "../../application/ports";
import { CompetitionAwardWriter } from "./player-award.writer";
import { CompetitionPrizeWriter } from "./tournament-prize.writer";
import { CompetitionLineupWriter } from "./match-lineup.writer";
import { CompetitionTournamentWriter } from "./tournament.writer";
import { CompetitionMatchWriter } from "./match.writer";
import { CompetitionEventWriter } from "./event.writer";
import { CompetitionDeletionStore } from "./competition-deletion.store";
import { PandascoreExclusionStore } from "./pandascore-exclusion.store";
import { CompetitionMergeStore } from "./competition-merge.store";

const lazyWriteScope = (em: EntityManager) => {
  let tournaments: CompetitionTournamentWriter | undefined;
  let events: CompetitionEventWriter | undefined;
  let matches: CompetitionMatchWriter | undefined;
  let rosters: RosterSyncWriter | undefined;
  let awards: CompetitionAwardWriter | undefined;
  let prizes: CompetitionPrizeWriter | undefined;
  let lineups: CompetitionLineupWriter | undefined;
  let deletions: CompetitionDeletionStore | undefined;
  let exclusions: PandascoreExclusionStore | undefined;
  let merges: CompetitionMergeStore | undefined;
  const tournamentWriter = () => (tournaments ??= new CompetitionTournamentWriter(em));

  return {
    get awards() {
      return (awards ??= new CompetitionAwardWriter(em));
    },
    comments: {
      deleteForMatch: async (matchId: string) => {
        await replyDeletion(em).deleteAllForTarget("match", matchId);
      },
    },
    get deletions() {
      return (deletions ??= new CompetitionDeletionStore(em));
    },
    get events() {
      return (events ??= new CompetitionEventWriter(em));
    },
    get exclusions() {
      return (exclusions ??= new PandascoreExclusionStore(em));
    },
    get lineups() {
      return (lineups ??= new CompetitionLineupWriter(em));
    },
    linkProposals: pandascoreLinkProposals(em),
    get matches() {
      return (matches ??= new CompetitionMatchWriter(em, tournamentWriter()));
    },
    get merges() {
      return (merges ??= new CompetitionMergeStore(em));
    },
    get prizes() {
      return (prizes ??= new CompetitionPrizeWriter(em));
    },
    get rosters() {
      return (rosters ??= new RosterSyncWriter(em));
    },
    get tournaments() {
      return tournamentWriter();
    },
  };
};

export class MikroOrmCompetitionTransaction implements CompetitionTransaction {
  constructor(private readonly em: EntityManager) {}
  async run<T>(work: (scope: CompetitionWriteScope) => Promise<T>) {
    return await this.em.transactional(async (em) => {
      const result = await work(lazyWriteScope(em));
      await em.flush();

      return result;
    });
  }
}
