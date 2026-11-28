import type { ContractRole, DataSource, PlayerStatus } from "@sarpbc/types";
import { isStaffField } from "../../common/domain/staff-fields";
import { linkPandascore } from "./link-pandascore";
import type { ImportedPlayerProfile } from "./imported-profile";
import type { Contract } from "./contract";
import type { PlayerPhoto } from "./player-photo";
import type { Team } from "./team";

const roleFromPandascore = (role: string | null) => {
  switch (
    role
      ?.trim()
      .toLowerCase()
      .replaceAll(/[\s-]+/gu, "_") ??
    ""
  ) {
    case "coach":
    case "head_coach": {
      return "coach" satisfies ContractRole;
    }

    case "assistant_coach":
    case "co_coach": {
      return "assistant_coach" satisfies ContractRole;
    }

    case "analyst": {
      return "analyst" satisfies ContractRole;
    }

    case "manager":
    case "staff": {
      return "manager" satisfies ContractRole;
    }

    default: {
      return "active" satisfies ContractRole;
    }
  }
};

export type PlayerStaffField = "name" | "firstName" | "lastName" | "birthday" | "nationality";

export class Player {
  id = "";
  name = "";
  team: Team | null = null;
  birthday: Date | null = null;
  nationality: string | null = null;
  firstName: string | null = null;
  lastName: string | null = null;
  imageUrl: string | null = null;
  role: string | null = null;
  contractRole: ContractRole | null = null;
  status: PlayerStatus = "active";
  slug = "";
  pandascoreId: number | null = null;
  source: DataSource = "manual";
  sourceUrl: string | null = null;
  staffFields: PlayerStaffField[] = [];
  mergedIntoId: string | null = null;
  contracts: Contract[] = [];
  photos: PlayerPhoto[] = [];
  linkPandascore(pandascoreId: number) {
    linkPandascore(this, pandascoreId);
  }
  synchronizeProfile(input: ImportedPlayerProfile) {
    this.linkPandascore(input.pandascoreId);

    if (!isStaffField(this, "name")) {
      this.name = input.name;
    }

    if (!isStaffField(this, "firstName")) {
      this.firstName = input.firstName ?? null;
    }

    if (!isStaffField(this, "lastName")) {
      this.lastName = input.lastName ?? null;
    }

    if (!isStaffField(this, "birthday")) {
      this.birthday = input.birthday ? new Date(input.birthday) : null;
    }

    if (!isStaffField(this, "nationality")) {
      this.nationality = input.nationality ?? null;
    }

    if (
      (this.imageUrl === null || this.imageUrl === "") &&
      input.imageUrl !== undefined &&
      input.imageUrl !== ""
    ) {
      this.imageUrl = input.imageUrl;
    }

    if (input.role !== undefined) {
      this.role = input.role;
    }
  }
  currentRole() {
    if (!this.team) {
      return null satisfies ContractRole | null;
    }

    return this.contractRole ?? (roleFromPandascore(this.role) satisfies ContractRole | null);
  }
  replaceProfilePhoto(url: string | null) {
    const archived =
      this.imageUrl !== null && this.imageUrl !== "" && this.imageUrl !== url
        ? this.imageUrl
        : null;

    this.imageUrl = url;

    return archived;
  }
}
