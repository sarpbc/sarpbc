import type { PandascoreExclusionRef } from "../../domain/pandascore-exclusion";
import type { UpsertTournamentCommand } from "../feed";
import type { PandascoreExclusionQueries, PandascoreExclusionWriter } from "../ports";

type ExcludedIds = Awaited<ReturnType<PandascoreExclusionQueries["excludedIds"]>>;

/** The staff exclusion that keeps this provider tournament out, by its own id or its serie's. */
export const syncExclusion = async (
  exclusions: Pick<PandascoreExclusionWriter, "excluded">,
  command: UpsertTournamentCommand,
) => {
  const tournament = {
    kind: "tournament",
    pandascoreId: command.pandascoreId,
  } satisfies PandascoreExclusionRef;

  if (await exclusions.excluded(tournament)) {
    return tournament;
  }

  if (!command.serie) {
    return null;
  }

  const serie = {
    kind: "serie",
    pandascoreId: command.serie.pandascoreId,
  } satisfies PandascoreExclusionRef;

  return (await exclusions.excluded(serie)) ? serie : null;
};

export const isExcludedFromSync = (ids: ExcludedIds, command: UpsertTournamentCommand) =>
  ids.tournaments.has(command.pandascoreId) ||
  (command.serie !== undefined && ids.series.has(command.serie.pandascoreId));
