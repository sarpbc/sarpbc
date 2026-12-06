import type { RosterChange, TeamMergeTransfer } from "@sarpbc/types";
import type { RosterNameIds } from "./ports";

type Kind = RosterChange["kind"];

type ChangeMap = { [K in Kind]: Extract<RosterChange, { kind: K }> };

export type RosterReferences = Partial<Omit<RosterNameIds, "users">>;

const given = (id: string | undefined) => (id === undefined || id === "" ? [] : [id]);

const transferred = (transfer: TeamMergeTransfer | undefined) =>
  (transfer?.stages ?? []).map(({ tournamentId }) => tournamentId);

type ReferenceTable = { [K in Kind]: (change: ChangeMap[K]) => RosterReferences };

const references: ReferenceTable = {
  add_player_to_team: (change) => ({ players: [change.playerId], teams: [change.teamId] }),
  add_team_alias: (change) => ({ teams: [change.teamId] }),
  award_player: (change) => ({
    players: [change.playerId],
    teams: [change.teamId],
    tournaments: [change.tournamentId],
  }),
  award_season_player: (change) => ({ players: [change.playerId], seasons: [change.seasonId] }),
  create_contract: (change) => ({ players: [change.playerId], teams: [change.teamId] }),
  create_player: (change) => ({ teams: change.teamId === undefined ? [] : [change.teamId] }),
  create_team: () => ({}),
  delete_event: (change) => ({ events: [change.eventId] }),
  delete_match: (change) => ({ matches: [change.matchId] }),
  delete_team: (change) => ({
    teams: [change.teamId, ...given(change.mergeIntoTeamId)],
    tournaments: transferred(change.transfer),
  }),
  delete_tournament: (change) => ({ tournaments: [change.tournamentId] }),
  link_pandascore: (change) => ({
    tournaments: [
      change.tournamentId,
      ...(change.candidates ?? []).map(({ tournamentId }) => tournamentId),
    ],
  }),
  merge_players: (change) => ({ players: [change.keptId, change.duplicateId] }),
  merge_teams: (change) => ({
    teams: [change.keptId, change.duplicateId],
    tournaments: transferred(change.transfer),
  }),
  remove_player_from_team: (change) => ({ players: [change.playerId], teams: [change.teamId] }),
  set_circuit_stage_scale: (change) => ({
    circuits: [change.circuitId],
    teams: [
      ...(change.regionTeamIds ?? []),
      ...(change.finishes ?? []).map(({ teamId }) => teamId),
    ],
    tournaments: [change.tournamentId],
  }),
  set_event_streams: (change) => ({ events: [change.eventId] }),
  set_event_viewership: (change) => ({ events: [change.eventId] }),
  set_match_lineups: (change) => ({
    matches: [change.matchId],
    players: change.lineups.flatMap(({ playerIds }) => playerIds),
  }),
  set_match_streams: (change) => ({ matches: [change.matchId] }),
  set_match_viewership: (change) => ({ matches: [change.matchId] }),
  set_tournament_prizes: (change) => ({
    players: change.prizes.flatMap(({ playerIds }) => playerIds),
    teams: change.prizes.map(({ teamId }) => teamId),
    tournaments: [change.tournamentId],
  }),
  set_tournament_roster: (change) => ({
    players: change.playerIds,
    teams: [change.teamId],
    tournaments: [change.tournamentId],
  }),
  set_tournament_streams: (change) => ({ tournaments: [change.tournamentId] }),
  update_contract: (change) => ({ players: [change.playerId], teams: given(change.teamId) }),
  update_player: (change) => ({ players: [change.playerId] }),
  update_team: (change) => ({ teams: [change.teamId] }),
  update_team_alias: (change) => ({ teams: [change.teamId] }),
  update_tournament_prize: (change) => ({
    players: change.patch.playerIds ?? [],
    teams: [change.teamId],
    tournaments: [change.tournamentId],
  }),
  upload_team_logo: (change) => ({ teams: [change.teamId] }),
};

const referencesFor = <K extends Kind>(kind: K, change: ChangeMap[K]) => references[kind](change);

/** Every entity a change names, by the kind of entity. */
export const referencesOf = (change: RosterChange) => referencesFor(change.kind, change);
