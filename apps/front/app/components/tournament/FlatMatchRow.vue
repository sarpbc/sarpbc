<script lang="ts" setup>
import type { TournamentDetailMatch } from "@sarpbc/types";
import { resolveMatchDiscoveryStatus } from "~/utils/match-discovery-analytics";

const { match, tournamentId } = defineProps<{
  match: TournamentDetailMatch;
  tournamentId: string;
}>();

const discoveryStatus = computed(() => resolveMatchDiscoveryStatus(match));

const openSlotLabel = useOpenSlotLabel();

const placeholder = (index: number) => {
  const candidates = pendingSlotCandidates(match.participants, match.pendingSides, index);

  return candidates ? openSlotLabel(candidates) : null;
};
</script>

<template>
  <TournamentMatchScoreLink
    :match="match"
    :name="match.name"
    :team-a-name="slotName(match.participants, 0)"
    :team-b-name="slotName(match.participants, 1)"
    :team-a-placeholder="placeholder(0)"
    :team-b-placeholder="placeholder(1)"
    :participant-a-id="match.participants?.[0]?.id"
    :participant-b-id="match.participants?.[1]?.id"
    :results="match.results"
    :forfeited-by="match.forfeitedBy"
    :tournament-id="tournamentId"
    :match-status="discoveryStatus"
    discovery-source="tournament_hub"
    :discovery-status="discoveryStatus"
  />
</template>
