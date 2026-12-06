import type { CompetitionAfterCommit } from "../after-commit";
import type {
  CompetitionTransaction,
  CompetitionWriteScope,
  CompetitionDiagnostics,
} from "../ports";
import type { CompetitionIncident, UpsertMatchCommand, UpsertTournamentCommand } from "../feed";
import { assertPandascoreUpsertAllowed } from "../../domain/tournament-source";
import { excludedImportError } from "../../domain/pandascore-exclusion";
import type { AppliedTournament, TournamentImport } from "./sync-applied";
import { applyDeletion, applyLeague, applySerie } from "./sync-catalog";
import { applyMatches } from "./sync-matches";
import { applyTournament, settleEndAt } from "./sync-tournament";
import { syncExclusion } from "./sync-exclusions";

type IncidentChange = Exclude<CompetitionIncident, { changeType: "deletion" }>;

export class CompetitionSyncService {
  constructor(
    private readonly transaction: CompetitionTransaction,
    private readonly afterCommit: CompetitionAfterCommit,
    private readonly diagnostics: CompetitionDiagnostics,
  ) {}
  /**
   * An explicit import: a tournament or serie staff deleted is refused until they lift its
   * exclusion. With `linkTournamentId`, that manual stage becomes the PandaScore one, absorbing the
   * stage the sync already imported for it. A tournament that may be a manual stage is left for
   * staff to confirm.
   */
  async upsertTournament(
    command: UpsertTournamentCommand,
    matches: UpsertMatchCommand[] = [],
    linkTournamentId?: string,
  ) {
    const result = await this.transaction.run(async (scope) => {
      const exclusion = await syncExclusion(scope.exclusions, command);

      if (exclusion) {
        throw excludedImportError(exclusion);
      }

      const applied = await applyTournament(scope, this.diagnostics, command, linkTournamentId);

      if (applied.kind === "proposed") {
        return { outcome: applied satisfies TournamentImport, settled: null };
      }

      const { tournament, stageIds, preclaims, merged } = applied;
      const written = await applyMatches(scope, tournament, matches, preclaims);
      await settleEndAt(scope, tournament);

      return {
        outcome: {
          claimedMatches: written.claimed,
          createdMatches: written.created,
          kind: "imported",
          merged,
          tournament,
        } satisfies TournamentImport,
        settled: { decidedMatchIds: written.decided, tournamentIds: stageIds },
      };
    });

    if (result.settled) {
      await this.afterCommit.settle(result.settled);
    }

    return result.outcome satisfies TournamentImport;
  }
  async applyIncident(incident: CompetitionIncident, backfill?: UpsertTournamentCommand | null) {
    const applied = await this.transaction.run(async (scope) =>
      incident.changeType === "deletion"
        ? await applyDeletion(scope, incident)
        : await this.applyChange(scope, incident, backfill),
    );

    if (applied) {
      await this.afterCommit.settle({
        decidedMatchIds: applied.matches,
        tournamentIds: applied.stageIds,
      });
    }
  }
  private async applyChange(
    scope: CompetitionWriteScope,
    incident: IncidentChange,
    backfill: UpsertTournamentCommand | null | undefined,
  ) {
    switch (incident.kind) {
      case "tournament": {
        if (await syncExclusion(scope.exclusions, incident.command)) {
          return null;
        }

        const applied = await applyTournament(scope, this.diagnostics, incident.command);

        if (applied.kind === "proposed") {
          return null;
        }

        await settleEndAt(scope, applied.tournament);

        return { matches: [], stageIds: applied.stageIds };
      }

      case "match": {
        const pandascoreId = incident.command.tournamentPandascoreId;
        const existing = await scope.tournaments.byPandascoreId(pandascoreId);

        let applied: AppliedTournament | null = null;

        if (existing) {
          applied = { stageIds: [existing.id], tournament: existing };
        } else if (backfill && !(await syncExclusion(scope.exclusions, backfill))) {
          const backfilled = await applyTournament(scope, this.diagnostics, backfill);
          applied = backfilled.kind === "applied" ? backfilled : null;
        }

        if (!applied) {
          return null;
        }

        assertPandascoreUpsertAllowed(applied.tournament, pandascoreId);
        const written = await applyMatches(scope, applied.tournament, [incident.command]);
        await settleEndAt(scope, applied.tournament);

        return { matches: written.decided, stageIds: applied.stageIds };
      }

      case "team": {
        await scope.rosters.upsertTeam(incident.command);

        return null;
      }

      case "player": {
        const currentTeam = incident.command.currentTeam
          ? await scope.rosters.upsertTeam(incident.command.currentTeam)
          : null;

        await scope.rosters.upsertPlayer(incident.command.player, currentTeam?.id ?? null);

        return null;
      }

      case "league": {
        await applyLeague(scope, incident.command);

        return null;
      }

      case "serie": {
        const serie = { kind: "serie", pandascoreId: incident.command.pandascoreId } as const;

        return (await scope.exclusions.excluded(serie))
          ? null
          : await applySerie(scope.events, incident.command);
      }

      default: {
        const neverIncident: never = incident;

        return neverIncident;
      }
    }
  }
}
