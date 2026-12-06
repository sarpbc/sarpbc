import { TEAM_SIZE_BY_FORMAT } from "@sarpbc/utils";
import type { ParticipantPlayer, TournamentDetail, TournamentFormat } from "@sarpbc/types";
import type { ManualTournamentInput } from "./tournaments";

export interface ManualTournamentFormState {
  name: string;
  /** Empty when creating the tournament with a new event of its own. */
  eventId: string;
  slug: string;
  tier: string;
  leagueId: string;
  beginAt: string;
  endAt: string;
  imageUrl: string;
  format: TournamentFormat;
  teamIds: string[];
  playerParticipants: ParticipantPlayer[][];
  hasBracket: boolean;
}

export const createEmptyTournamentFormState = () => {
  const state: ManualTournamentFormState = {
    beginAt: "",
    endAt: "",
    eventId: "",
    format: "3v3",
    hasBracket: false,
    imageUrl: "",
    leagueId: "",
    name: "",
    playerParticipants: [],
    slug: "",
    teamIds: [],
    tier: "",
  };

  return state;
};

export const tournamentToFormState = (tournament: TournamentDetail) =>
  ({
    beginAt: formatDateForInput(tournament.beginAt),
    endAt: formatDateForInput(tournament.endAt),
    eventId: tournament.event.id,
    format: tournament.format,
    hasBracket: tournament.hasBracket,
    imageUrl: tournament.imageUrl ?? "",
    leagueId: tournament.league?.id ?? "",
    name: tournament.name ?? "",
    playerParticipants: tournament.participants.flatMap(({ team, players }) =>
      team ? [] : [players.map(({ id, imageUrl, name, slug }) => ({ id, imageUrl, name, slug }))],
    ),
    slug: tournament.event.slug,
    teamIds: tournament.participants.flatMap(({ team }) => (team ? [team.id] : [])),
    tier: tournament.tier ?? "",
  }) satisfies ManualTournamentFormState;

/** The slug belongs to the event, so it only applies while the tournament keeps its event. */
export const editsEventSlug = (
  state: ManualTournamentFormState,
  original: TournamentDetail | null,
) => (original ? state.eventId === original.event.id : !state.eventId);

export const buildManualTournamentPayload = (
  state: ManualTournamentFormState,
  original: TournamentDetail | null,
) => {
  const payload: ManualTournamentInput = {
    name: state.name.trim(),
  };

  const trimmedSlug = state.slug.trim();

  if (!editsEventSlug(state, original)) {
    payload.eventId = state.eventId;
  } else if (trimmedSlug && trimmedSlug !== original?.event.slug) {
    payload.slug = trimmedSlug;
  }

  const trimmedTier = state.tier.trim();

  if (original) {
    payload.tier = trimmedTier || null;
  } else if (trimmedTier) {
    payload.tier = trimmedTier;
  }

  payload.leagueId = state.leagueId || null;
  payload.beginAt = state.beginAt || null;
  payload.endAt = state.endAt || null;

  const trimmedImageUrl = state.imageUrl.trim();
  payload.imageUrl = trimmedImageUrl || null;
  payload.format = state.format;
  payload.teamIds = state.format === "1v1" ? [] : state.teamIds;
  payload.playerParticipants =
    state.format === "3v3"
      ? []
      : state.playerParticipants.map((players) => players.map(({ id }) => id));
  payload.hasBracket = state.hasBracket;

  return payload;
};

const sortedKey = (values: readonly string[]) => values.toSorted().join(",");

/** Sends only the fields that changed, so an unchanged PandaScore value never counts as a correction. */
export const buildSyncedTournamentPayload = (
  state: ManualTournamentFormState,
  original: TournamentDetail,
) => {
  const before = tournamentToFormState(original);
  const payload: Partial<ManualTournamentInput> = { imageUrl: state.imageUrl.trim() || null };
  const name = state.name.trim();
  const tier = state.tier.trim();

  if (name !== before.name) {
    payload.name = name;
  }

  if (tier !== before.tier) {
    payload.tier = tier || null;
  }

  if (state.leagueId !== before.leagueId) {
    payload.leagueId = state.leagueId || null;
  }

  if (state.beginAt !== before.beginAt) {
    payload.beginAt = state.beginAt || null;
  }

  if (state.endAt !== before.endAt) {
    payload.endAt = state.endAt || null;
  }

  if (state.eventId !== before.eventId) {
    payload.eventId = state.eventId;
  }

  if (state.format !== before.format) {
    payload.format = state.format;
  }

  if (state.hasBracket !== before.hasBracket) {
    payload.hasBracket = state.hasBracket;
  }

  const teamIds = state.format === "1v1" ? [] : state.teamIds;

  if (sortedKey(teamIds) !== sortedKey(before.teamIds)) {
    payload.teamIds = teamIds;
  }

  const playerParticipants =
    state.format === "3v3"
      ? []
      : state.playerParticipants.map((players) => players.map(({ id }) => id));

  const groupsKey = (groups: string[][]) => sortedKey(groups.map(sortedKey));

  if (
    groupsKey(playerParticipants) !==
    groupsKey(before.playerParticipants.map((players) => players.map(({ id }) => id)))
  ) {
    payload.playerParticipants = playerParticipants;
  }

  return payload;
};

const validateTournamentDetails = (state: ManualTournamentFormState) => {
  if (!state.name.trim()) {
    return "nameRequired";
  }

  if (state.beginAt && state.endAt && state.endAt < state.beginAt) {
    return "endBeforeStart";
  }

  return null;
};

export const validateManualTournamentForm = (state: ManualTournamentFormState) => {
  const detailsError = validateTournamentDetails(state);

  if (detailsError) {
    return detailsError;
  }

  if (
    state.format !== "3v3" &&
    state.playerParticipants.some((players) => players.length !== TEAM_SIZE_BY_FORMAT[state.format])
  ) {
    return "incompletePlayerParticipant";
  }

  return null;
};
