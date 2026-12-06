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

const playerIds = (groups: ParticipantPlayer[][]) =>
  groups.map((players) => players.map(({ id }) => id));

const teamIdsOf = (state: ManualTournamentFormState) =>
  state.format === "1v1" ? [] : state.teamIds;

const playerParticipantsOf = (state: ManualTournamentFormState) =>
  state.format === "3v3" ? [] : playerIds(state.playerParticipants);

export const buildManualTournamentPayload = (
  state: ManualTournamentFormState,
  original: TournamentDetail | null,
) => {
  const keepsEvent = editsEventSlug(state, original);
  const slug = state.slug.trim();
  const tier = state.tier.trim();

  return {
    beginAt: state.beginAt || null,
    endAt: state.endAt || null,
    eventId: keepsEvent ? undefined : state.eventId,
    format: state.format,
    hasBracket: state.hasBracket,
    imageUrl: state.imageUrl.trim() || null,
    leagueId: state.leagueId || null,
    name: state.name.trim(),
    playerParticipants: playerParticipantsOf(state),
    slug: keepsEvent && slug && slug !== original?.event.slug ? slug : undefined,
    teamIds: teamIdsOf(state),
    tier: original ? tier || null : tier || undefined,
  } satisfies ManualTournamentInput;
};

const sortedKey = (values: readonly string[]) => values.toSorted().join(",");

const groupsKey = (groups: string[][]) => sortedKey(groups.map(sortedKey));

/** Sends only the fields that changed, so an unchanged PandaScore value never counts as a correction. */
export const buildSyncedTournamentPayload = (
  state: ManualTournamentFormState,
  original: TournamentDetail,
) => {
  const before = tournamentToFormState(original);
  const changed = (key: keyof ManualTournamentFormState) => state[key] !== before[key];
  const name = state.name.trim();
  const tier = state.tier.trim();
  const teamIds = teamIdsOf(state);
  const playerParticipants = playerParticipantsOf(state);

  return {
    beginAt: changed("beginAt") ? state.beginAt || null : undefined,
    endAt: changed("endAt") ? state.endAt || null : undefined,
    eventId: changed("eventId") ? state.eventId : undefined,
    format: changed("format") ? state.format : undefined,
    hasBracket: changed("hasBracket") ? state.hasBracket : undefined,
    imageUrl: state.imageUrl.trim() || null,
    leagueId: changed("leagueId") ? state.leagueId || null : undefined,
    name: name === before.name ? undefined : name,
    playerParticipants:
      groupsKey(playerParticipants) === groupsKey(playerIds(before.playerParticipants))
        ? undefined
        : playerParticipants,
    teamIds: sortedKey(teamIds) === sortedKey(before.teamIds) ? undefined : teamIds,
    tier: tier === before.tier ? undefined : tier || null,
  } satisfies Partial<ManualTournamentInput>;
};

export const validateManualTournamentForm = (state: ManualTournamentFormState) => {
  if (!state.name.trim()) {
    return "nameRequired";
  }

  if (state.beginAt && state.endAt && state.endAt < state.beginAt) {
    return "endBeforeStart";
  }

  return state.format !== "3v3" &&
    state.playerParticipants.some((players) => players.length !== TEAM_SIZE_BY_FORMAT[state.format])
    ? "incompletePlayerParticipant"
    : null;
};

export const useTournamentFormOptions = async () => {
  const [leagues, events, teams] = await Promise.all([
    useLazyAsyncData("admin-tournament-leagues", getTournamentLeagues, {
      default: () => [],
      server: false,
    }),
    useLazyAsyncData("admin-manual-events", getManualEvents, {
      default: () => [],
      server: false,
    }),
    useLazyAsyncData("admin-tournament-teams", getEveryTeam, {
      default: () => [],
      server: false,
    }),
  ]);

  return {
    error: computed(() => leagues.error.value ?? events.error.value ?? teams.error.value),
    events: events.data,
    eventsPending: computed(() => events.status.value === "pending"),
    leagues: leagues.data,
    refresh: async () => {
      await Promise.all([leagues.refresh(), events.refresh(), teams.refresh()]);
    },
    teams: teams.data,
    teamsPending: computed(() => teams.status.value === "pending"),
  };
};
