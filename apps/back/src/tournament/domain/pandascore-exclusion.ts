import type { PandascoreExclusionKind } from "@sarpbc/types";
import { ConflictError } from "../../common/domain/errors/conflict-error";

export interface PandascoreExclusionRef {
  kind: PandascoreExclusionKind;
  pandascoreId: number;
}

export interface PandascoreExclusionEntry extends PandascoreExclusionRef {
  name: string;
  excludedById: string | null;
}

export const excludedImportError = ({ kind, pandascoreId }: PandascoreExclusionRef) =>
  new ConflictError(
    `PandaScore ${kind} ${pandascoreId} was deleted by staff and is excluded from the sync. Lift the exclusion in the admin (Tournaments, PandaScore exclusions) to import it again.`,
  );
