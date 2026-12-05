import type { MaybeRef } from "vue";
import type { ContractRole, Transfer } from "@sarpbc/types";

export interface TransferQuery {
  team?: string;
  roles?: string;
  limit: number;
  offset?: number;
}

export const getTransfers = async (query: TransferQuery) => {
  const res = await apiFetch<{ transfers?: Transfer[]; count?: number }>(`/transfers`, {
    method: "GET",
    query,
  });

  const transfers = res.transfers ?? [];

  return { total: res.count ?? transfers.length, transfers };
};

const LATEST_ROLES = ["active", "benched", "loaned", "coach"] satisfies ContractRole[];

/** The latest moves of players and head coaches, optionally around one team. */
export const useLatestTransfers = (team: MaybeRef<string | undefined>, limit = 5) => {
  const teamRef = toRef(team);

  const { data, pending, error, refresh } = useLazyAsyncData(
    () => `latest-transfers-${teamRef.value ?? "all"}-${limit}`,
    async () => await getTransfers({ limit, roles: LATEST_ROLES.join(","), team: teamRef.value }),
    {
      default: () => ({ total: 0, transfers: [] }),
      getCachedData: (key, nuxtApp, { cause }) =>
        canReuseSharedData(key, nuxtApp, cause)
          ? useNuxtData<Awaited<ReturnType<typeof getTransfers>>>(key).data.value
          : undefined,
      watch: [teamRef],
    },
  );

  const transfers = computed(() => data.value?.transfers ?? []);

  return { error, pending, refresh, transfers };
};
