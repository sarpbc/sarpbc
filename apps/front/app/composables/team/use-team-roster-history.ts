import { isNonEmptyString, isStaffContractRole } from "@sarpbc/utils";
import type { MaybeRef } from "vue";
import type { TeamContract } from "@sarpbc/types";
import { getTeamContracts } from "~/composables/team/api";
import type { RosterStint, RosterTimelineRow, TeamRosterTimeline } from "~/types/roster";

interface TeamRosterHistoryPayload {
  contracts: TeamContract[];
  fetchedAt: number;
}

const toStint = (contract: TeamContract, now: number) => {
  const startMs = new Date(contract.startDate).getTime();

  if (Number.isNaN(startMs) || startMs > now) {
    return null;
  }

  const parsedEnd = isNonEmptyString(contract.endDate)
    ? new Date(contract.endDate).getTime()
    : Number.NaN;

  return {
    contractId: contract.id,
    endMs: Number.isNaN(parsedEnd) ? null : Math.max(parsedEnd, startMs),
    role: contract.role,
    startMs,
  } satisfies RosterStint;
};

const groupRows = (contracts: readonly TeamContract[], now: number) => {
  const rows = new Map<string, RosterTimelineRow>();

  for (const contract of contracts) {
    const stint = toStint(contract, now);

    if (!stint) {
      continue;
    }

    const row = rows.get(contract.player.id) ?? {
      current: false,
      imageUrl: contract.player.imageUrl,
      name: contract.player.name,
      playerId: contract.player.id,
      slug: contract.player.slug,
      stints: [],
    };

    row.stints.push(stint);
    row.current ||= stint.endMs === null;
    rows.set(contract.player.id, row);
  }

  return [...rows.values()]
    .map((row) => ({ ...row, stints: row.stints.toSorted((a, b) => a.startMs - b.startMs) }))
    .toSorted(
      (a, b) =>
        (b.stints.at(-1)?.startMs ?? 0) - (a.stints.at(-1)?.startMs ?? 0) ||
        a.name.localeCompare(b.name, "en"),
    );
};

const buildTeamRosterTimeline = (contracts: readonly TeamContract[], now: number) => {
  const players = groupRows(
    contracts.filter((contract) => !isStaffContractRole(contract.role)),
    now,
  );

  const staff = groupRows(
    contracts.filter((contract) => isStaffContractRole(contract.role)),
    now,
  );

  const stints = [...players, ...staff].flatMap((row) => row.stints);

  if (stints.length === 0) {
    return null;
  }

  return {
    endMs: stints.some((stint) => stint.endMs === null)
      ? now
      : Math.max(...stints.map((stint) => stint.endMs ?? now)),
    players,
    staff,
    startMs: Math.min(...stints.map((stint) => stint.startMs)),
  } satisfies TeamRosterTimeline;
};

export const useTeamRosterHistory = (teamId: MaybeRef<string | undefined>) => {
  const teamIdRef = toRef(teamId);

  const { data, pending, error, refresh } = useAsyncData<TeamRosterHistoryPayload>(
    () => `team-roster-history-${teamIdRef.value ?? "unknown"}`,
    async () => ({
      contracts: isNonEmptyString(teamIdRef.value) ? await getTeamContracts(teamIdRef.value) : [],
      fetchedAt: Date.now(),
    }),
    {
      default: () => ({ contracts: [], fetchedAt: 0 }),
      watch: [teamIdRef],
    },
  );

  const timeline = computed(() =>
    buildTeamRosterTimeline(data.value?.contracts ?? [], data.value?.fetchedAt ?? 0),
  );

  return {
    error,
    pending,
    refresh,
    timeline,
  };
};
