import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { markStaffFields } from "../../common/domain/staff-fields";
import type { StaffCorrected } from "../../common/domain/staff-fields";
import type { DataSource } from "@sarpbc/types";
import type { TournamentStaffField } from "./tournament";

const PANDASCORE_STRUCTURE = [
  "eventId",
  "slug",
  "format",
  "teamIds",
  "playerParticipants",
  "rosters",
  "hasBracket",
] as const;

/** On a PandaScore stage staff correct values, while its event, participants and bracket stay synced. */
export const assertTournamentUpdateAllowed = (
  source: DataSource,
  patch: {
    eventId?: string;
    slug?: string;
    format?: string;
    teamIds?: string[];
    playerParticipants?: string[][];
    rosters?: readonly object[];
    hasBracket?: boolean;
  },
) => {
  switch (source) {
    case "manual":
    case "startgg": {
      return;
    }

    case "pandascore": {
      const structural = PANDASCORE_STRUCTURE.filter((field) => patch[field] !== undefined);

      if (structural.length === 0) {
        return;
      }

      throw new InvalidInputError(
        `PandaScore manages the event, slug, format, participants and bracket of this stage; correct a roster with set_tournament_roster. Remove ${structural.join(", ")}.`,
      );
    }

    default: {
      const exhaustive: never = source;

      throw new Error(`Unhandled source: ${String(exhaustive)}`);
    }
  }
};

export const assertPandascoreSyncAllowed = (source: DataSource) => {
  if (source !== "pandascore") {
    throw new Error(`Cannot sync a ${source} tournament from PandaScore`);
  }
};

export const assertPandascoreUpsertAllowed = (
  tournament: { id: string; source: DataSource },
  pandascoreId: number,
) => {
  if (tournament.source !== "pandascore") {
    throw new Error(
      `Refusing PandaScore upsert for id ${pandascoreId}: tournament ${tournament.id} is source=${tournament.source}`,
    );
  }
};

export const claimForPandascore = (
  tournament: {
    id: string;
    source: DataSource;
    pandascoreId: number | null;
    endAt: Date | null;
  } & StaffCorrected<TournamentStaffField>,
  pandascoreId: number,
  providerEndAt: Date | null,
) => {
  if (tournament.source !== "manual") {
    throw new InvalidInputError(
      `Only manual tournaments can be linked to PandaScore; this one is source=${tournament.source}.`,
    );
  }

  tournament.source = "pandascore";
  tournament.pandascoreId = pandascoreId;

  if (tournament.endAt !== null && providerEndAt === null) {
    markStaffFields(tournament, ["endAt"]);
  }
};

export const assertTournamentDeletable = (source: DataSource) => {
  switch (source) {
    case "manual": {
      return;
    }

    case "pandascore":
    case "startgg": {
      throw new InvalidInputError(
        `Only manual stages can be deleted; this one is imported from ${source === "pandascore" ? "PandaScore" : "start.gg"}.`,
      );
    }

    default: {
      const exhaustive: never = source;

      throw new Error(`Unhandled source: ${String(exhaustive)}`);
    }
  }
};
