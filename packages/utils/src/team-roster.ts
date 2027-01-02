import { STAFF_CONTRACT_ROLES } from "@sarpbc/types";
import type { ContractRole, StaffContractRole } from "@sarpbc/types";

export const ACTIVE_ROSTER_LIMIT = 3;

const staffContractRoles: readonly (ContractRole | null | undefined)[] = STAFF_CONTRACT_ROLES;

export const isStaffContractRole = (
  role: ContractRole | null | undefined,
): role is StaffContractRole => staffContractRoles.includes(role);

const isActiveRosterPlayer = (player: { role?: ContractRole | null }) =>
  player.role === "active" || player.role === null || player.role === undefined;

export const selectActiveRosterPlayers = <T extends { role?: ContractRole | null }>(
  players: T[],
  limit: number = ACTIVE_ROSTER_LIMIT,
) => players.filter(isActiveRosterPlayer).slice(0, limit);

export const selectTeamStaff = <T extends { role?: ContractRole | null }>(players: T[]) =>
  players
    .flatMap((player) =>
      isStaffContractRole(player.role)
        ? [{ player, rank: STAFF_CONTRACT_ROLES.indexOf(player.role) }]
        : [],
    )
    .toSorted((a, b) => a.rank - b.rank)
    .map(({ player }) => player);
