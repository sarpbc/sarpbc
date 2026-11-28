import type { Opt } from "@mikro-orm/core";
import type { TeamStaffField } from "../../domain/team";
import { Collection } from "@mikro-orm/core";
import type { DataSource, TeamAlias as TeamAliasRecord } from "@sarpbc/types";
import type { Player } from "./player.entity";

export class Team {
  id!: string;
  name!: string;
  players = new Collection<Player>(this);
  active = true;
  national = false;
  location: string | null = null;
  imageUrl: string | null = null;
  darkModeImageUrl: string | null = null;
  logoLightUrl: string | null = null;
  logoDarkUrl: string | null = null;
  slug!: string;
  pandascoreId: number | null = null;
  source: DataSource = "manual";
  sourceUrl: string | null = null;
  staffFields: Opt<TeamStaffField[]> = [];
  mergedInto: Team | null = null;
  aliases: TeamAliasRecord[] = [];
}
