import type { ContractRole, Transfer } from "@sarpbc/types";

export const getTransfers = async (query: {
  team?: string;
  roles?: string;
  limit: number;
  offset?: number;
}) => {
  const res = await apiFetch<{ transfers: Transfer[]; count: number }>(`/transfers`, { query });

  return { total: res.count, transfers: res.transfers };
};

const LATEST_ROLES = ["active", "benched", "loaned", "coach"] satisfies ContractRole[];

/** The latest moves of players and head coaches, optionally around one team. */
export const useLatestTransfers = (team: () => string | undefined, limit: number) => {
  const { data, pending, error, refresh } = useLazyAsyncData(
    () => `latest-transfers-${team() ?? "all"}-${limit}`,
    async () => await getTransfers({ limit, roles: LATEST_ROLES.join(","), team: team() }),
    {
      default: () => ({ total: 0, transfers: [] }),
      getCachedData: (key, nuxtApp, { cause }) =>
        canReuseSharedData(key, nuxtApp, cause)
          ? useNuxtData<Awaited<ReturnType<typeof getTransfers>>>(key).data.value
          : undefined,
      watch: [team],
    },
  );

  return { error, pending, refresh, transfers: computed(() => data.value.transfers) };
};
