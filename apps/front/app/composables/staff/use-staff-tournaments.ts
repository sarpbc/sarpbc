import type { MaybeRef } from "vue";
import type { PlayerContract } from "@sarpbc/types";
import { getPlayerStaffTournaments } from "~/composables/player/api";
import type { Tournament } from "~/types/tournament";
import { splitTournaments, trophyListItem } from "~/composables/entity/use-entity-lists";
import { coversTournament, winnerTeamId } from "~/utils/contract-wins";

const wonDuringTenure = (tournament: Tournament, contracts: PlayerContract[]) =>
  contracts.some(
    (contract) =>
      contract.team.id === winnerTeamId(tournament) && coversTournament(contract, tournament),
  );

const endTime = ({ endAt }: Tournament) => (endAt ? new Date(endAt).getTime() : 0);

export const useStaffTournaments = (
  staffId: MaybeRef<string>,
  contracts: MaybeRef<PlayerContract[]>,
) => {
  const idRef = toRef(staffId);
  const contractsRef = toRef(contracts);

  const { data, pending, error, refresh } = useAsyncData(
    () => `staff-tournaments-${idRef.value}`,
    async () => ({
      // WARNING: fetchedAt is captured with the fetch so server and client build identical results on hydration.
      fetchedAt: Date.now(),
      tournaments: idRef.value ? await getPlayerStaffTournaments(idRef.value) : [],
    }),
    {
      default: () => ({ fetchedAt: 0, tournaments: [] }),
      watch: [idRef],
    },
  );

  const sections = computed(() =>
    splitTournaments(
      data.value?.tournaments ?? [],
      (tournament) => wonDuringTenure(tournament, contractsRef.value),
      data.value?.fetchedAt ?? 0,
    ),
  );

  const won = computed(() =>
    (data.value?.tournaments ?? [])
      .filter((tournament) => wonDuringTenure(tournament, contractsRef.value))
      .toSorted((a, b) => endTime(b) - endTime(a)),
  );

  return {
    error,
    live: computed(() => sections.value.live),
    past: computed(() => sections.value.past),
    pending,
    refresh,
    trophies: computed(() => won.value.map(trophyListItem)),
    upcoming: computed(() => sections.value.upcoming),
    won,
  };
};
