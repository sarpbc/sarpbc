import { mapSequentially } from "../../../common/application/sequentially";
import type { CompetitionFeed } from "../feed";
import type { PandascoreExclusionQueries, TournamentQueries } from "../ports";
import { isExcludedFromSync } from "./sync-exclusions";
import { CompetitionSyncService } from "./competition-sync.service";

export class SyncAllTournamentsUseCase {
  constructor(
    private readonly feed: CompetitionFeed,
    private readonly reads: Pick<TournamentQueries, "knownPandascoreIds">,
    private readonly synchronization: CompetitionSyncService,
    private readonly exclusions: Pick<PandascoreExclusionQueries, "excludedIds">,
  ) {}
  async execute() {
    const commands = await this.feed.getTournaments();
    const known = await this.reads.knownPandascoreIds();
    const excluded = await this.exclusions.excludedIds();

    // WARNING: upserts run in order; each may create the league, serie or event the next one reuses.
    const upserted = await mapSequentially(commands, async (command) => {
      if (known.has(command.pandascoreId) || isExcludedFromSync(excluded, command)) {
        return null;
      }

      const outcome = await this.synchronization.upsertTournament(command);
      known.add(command.pandascoreId);

      return outcome.kind === "imported" ? outcome.tournament.id : null;
    });

    return upserted.filter((id): id is string => id !== null);
  }
}
