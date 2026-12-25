import type { TeamMergeTransfer } from "@sarpbc/types";
import type { Contract } from "../domain/contract";
import type { Player } from "../domain/player";
import type { PlayerPhoto } from "../domain/player-photo";
import type { Team } from "../domain/team";
import type { TeamAlias } from "../domain/team-alias";
import type { TeamCompetitionReferences } from "../domain/team-deletion";
import type { TeamLogoFormat } from "../domain/team-logo";
import type { ContractOutline } from "../domain/transfer";
import type { ImportedPlayer } from "./imports";

export interface DirectorySearchProps {
  name: string;
  start: string;
  limit: number;
  offset: number;
}

export interface ContractMovementFilter {
  teamId?: string;
  playerId?: string;
  playerIds?: readonly string[];
}

export interface PlayerQueries {
  search: (options: Partial<DirectorySearchProps>) => Promise<Player[]>;
  searchAndCount: (options: Partial<DirectorySearchProps>) => Promise<[Player[], number]>;
  findById: (id: string) => Promise<Player | null>;
  findBySlug: (slug: string) => Promise<Player | null>;
  getRandomPlayer: () => Promise<Player | null>;
  nationalities: () => Promise<NationalityCount[]>;
  findByNationality: (code: string) => Promise<Player[]>;
  bornOnDay: (month: number, day: number) => Promise<Player[]>;
}

export interface NationalityCount {
  code: string;
  players: number;
}

export interface TeamQueries {
  search: (options: Partial<DirectorySearchProps>) => Promise<Team[]>;
  searchAndCount: (options: Partial<DirectorySearchProps>) => Promise<[Team[], number]>;
  findById: (id: string) => Promise<Team | null>;
  findBySlug: (slug: string) => Promise<Team | null>;
}

export interface ContractQueries {
  findByPlayer: (playerId: string) => Promise<Contract[]>;
  findPastContractsByPlayer: (playerId: string) => Promise<Contract[]>;
  findByTeam: (teamId: string) => Promise<Contract[]>;
  findFormerPlayersByTeam: (teamId: string) => Promise<Contract[]>;
  findMovements: (filter: ContractMovementFilter) => Promise<Contract[]>;
  findOutlines: (playerId?: string) => Promise<ContractOutline[]>;
  findByIds: (ids: readonly string[]) => Promise<Contract[]>;
  findMovementsOnDay: (month: number, day: number) => Promise<Contract[]>;
}

export interface PhotoQueries {
  findByPlayer: (playerId: string) => Promise<PlayerPhoto[]>;
}

export interface PlayerWriter extends Pick<PlayerQueries, "findById" | "findBySlug"> {
  save: (player: Player) => Promise<void>;
  delete: (player: Player) => Promise<void>;
}

export interface TeamWriter extends Pick<TeamQueries, "findById" | "findBySlug"> {
  redirectCount: (id: string) => Promise<number>;
  save: (team: Team) => Promise<void>;
  delete: (team: Team) => Promise<void>;
}

export interface ContractWriter extends Pick<ContractQueries, "findByPlayer" | "findByTeam"> {
  findById: (id: string) => Promise<Contract | null>;
  save: (contract: Contract) => Promise<void>;
  delete: (contract: Contract) => Promise<void>;
}

export interface PhotoWriter extends PhotoQueries {
  findById: (id: string) => Promise<PlayerPhoto | null>;
  save: (photo: PlayerPhoto) => Promise<void>;
  delete: (photo: PlayerPhoto) => Promise<void>;
}

export interface TeamAliasWriter {
  pandascoreOwner: (pandascoreId: number, exceptAliasId: string) => Promise<string | null>;
  save: (teamId: string, alias: TeamAlias) => Promise<void>;
  delete: (alias: TeamAlias) => Promise<void>;
}

export interface TeamAliasWriteScope {
  teams: Pick<TeamWriter, "findById">;
  aliases: TeamAliasWriter;
}

export interface TeamAliasTransaction {
  run: <T>(work: (scope: TeamAliasWriteScope) => Promise<T>) => Promise<T>;
}

export interface RosterWriteScope {
  players: PlayerWriter;
  teams: TeamWriter;
  contracts: ContractWriter;
  photos: PhotoWriter;
}

export interface RosterTransaction {
  run: <T>(work: (scope: RosterWriteScope) => Promise<T>) => Promise<T>;
}

/** Roster owns the merge; every feature whose tables reference a player or team implements this for its rows. */
export interface RosterReferenceMover {
  movePlayer: (fromId: string, toId: string) => Promise<void>;
  moveTeam: (fromId: string, toId: string) => Promise<void>;
}

export interface TeamCompetitionUsage {
  teamReferences: (teamId: string) => Promise<TeamCompetitionReferences>;
}

export interface TeamMatchup {
  id: string;
  name: string;
}

/** Competition rules of a team merge: stages both teams played fold into the kept team. */
export interface TeamParticipationMerge {
  matchesBetween: (teamId: string, otherTeamId: string) => Promise<TeamMatchup[]>;
  foldSharedStages: (fromId: string, toId: string) => Promise<TeamMergeTransfer>;
}

export interface RosterMergeWriteScope extends RosterWriteScope {
  aliases: Pick<TeamAliasWriter, "save">;
  references: RosterReferenceMover & TeamParticipationMerge;
}

export interface RosterMergeTransaction {
  run: <T>(work: (scope: RosterMergeWriteScope) => Promise<T>) => Promise<T>;
}

export interface CurrentRosterSource {
  load: () => Promise<ImportedPlayer[]>;
}

export interface CurrentRosterWriter {
  hasTeams: () => Promise<boolean>;
  syncCurrentTeams: (roster: ImportedPlayer[]) => Promise<void>;
}

export interface TeamLogoSource {
  download: (url: URL, maxBytes: number) => Promise<Uint8Array>;
}

export interface TeamLogoImages {
  dimensions: (bytes: Uint8Array) => Promise<{ width: number; height: number }>;
  normalize: (bytes: Uint8Array, format: TeamLogoFormat, pixels: number) => Promise<Uint8Array>;
}

export interface StoredTeamLogo {
  key: string;
  url: string;
}

export interface TeamLogoStorage {
  put: (key: string, bytes: Uint8Array, contentType: "image/webp") => Promise<StoredTeamLogo>;
  copy: (sourceKey: string, key: string) => Promise<StoredTeamLogo>;
  delete: (key: string) => Promise<void>;
}
