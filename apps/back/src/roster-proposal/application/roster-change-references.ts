import type { RosterChange, TeamMergeTransfer } from "@sarpbc/types";
import { proposalRefId } from "../domain/proposal-ref";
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
  set_event_streams: (change) => ({ events: [change.eventId] }),
  set_match_lineups: (change) => ({
    matches: [change.matchId],
    players: change.lineups.flatMap(({ playerIds }) => playerIds),
  }),
  set_match_streams: (change) => ({ matches: [change.matchId] }),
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

type IdMapper = (id: string) => string;

type IdRewriters = { [K in Kind]?: (change: ChangeMap[K], id: IdMapper) => ChangeMap[K] };

const idRewriters: IdRewriters = {
  add_player_to_team: (change, id) => ({
    ...change,
    playerId: id(change.playerId),
    teamId: id(change.teamId),
  }),
  add_team_alias: (change, id) => ({ ...change, teamId: id(change.teamId) }),
  create_contract: (change, id) => ({
    ...change,
    playerId: id(change.playerId),
    teamId: id(change.teamId),
  }),
  create_player: (change, id) =>
    change.teamId === undefined ? change : { ...change, teamId: id(change.teamId) },
  set_match_lineups: (change, id) => ({
    ...change,
    lineups: change.lineups.map((lineup) => ({ ...lineup, playerIds: lineup.playerIds.map(id) })),
  }),
  set_tournament_roster: (change, id) => ({ ...change, playerIds: change.playerIds.map(id) }),
};

export const acceptsProposalRefs = (kind: Kind) => kind in idRewriters;

const rewrite = <K extends Kind>(kind: K, change: ChangeMap[K], id: IdMapper) =>
  idRewriters[kind]?.(change, id) ?? change;

export const rewriteEntityIds = (change: RosterChange, id: IdMapper) =>
  rewrite(change.kind, change, id);

export const referencedProposalIds = (change: RosterChange) => {
  const { players = [], teams = [] } = referencesOf(change);

  return [
    ...new Set(
      [...players, ...teams].flatMap((id) => {
        const proposalId = proposalRefId(id);

        return proposalId === null ? [] : [proposalId];
      }),
    ),
  ];
};
