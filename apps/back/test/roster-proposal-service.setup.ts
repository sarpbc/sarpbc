import type {
  CircuitStageScaleInput,
  MatchLineupInput,
  StreamInput,
  Viewership,
} from "@sarpbc/types";
import { vi } from "vitest";
import { ConflictError } from "../src/common/domain/errors/conflict-error";
import { InvalidInputError } from "../src/common/domain/errors/invalid-input-error";
import { NotFoundError } from "../src/common/domain/errors/not-found-error";
import { Contract } from "../src/roster/domain/contract";
import { Player } from "../src/roster/domain/player";
import { Team } from "../src/roster/domain/team";
import { TeamAlias } from "../src/roster/domain/team-alias";
import { RosterProposal } from "../src/roster-proposal/domain/roster-proposal";
import type { RosterProposalStore } from "../src/roster-proposal/application/ports";
import { RosterProposalService } from "../src/roster-proposal/application/roster-proposal.service";
import { replaceStreams } from "../src/tournament/domain/stream";
import { Tournament } from "../src/tournament/domain/tournament";
import type { StreamEditSource, StreamOwner } from "../src/tournament/domain/stream";
import { requireViewership } from "../src/tournament/domain/viewership";
import type { ViewershipOwner } from "../src/tournament/domain/viewership";
import type { TournamentImport } from "../src/tournament/application/sync/sync-applied";

const teamGuard = async (id: string) => {
  if (id === "kc") {
    throw new ConflictError("Karmine Corp still has 3 contracts");
  }
};

const matchGuard = async (id: string) => {
  if (id === "missing-match") {
    throw new NotFoundError("Match not found");
  }

  if (id === "pandascore-match") {
    throw new InvalidInputError("Final is synced from PandaScore and cannot be deleted");
  }
};

const deletionGuard = async (id: string) => {
  if (id === "missing-stage") {
    throw new NotFoundError(`Tournament with id "${id}" was not found.`);
  }
};

const emptyPrizes = { prizepool: null, prizes: [], source: "manual" as const };

const stored = (key: string) => ({ key, url: `https://cdn.sarpbc.test/${key}` });

const awardError = (tournamentId: string, playerId: string) => {
  if (tournamentId === "startgg-cup") {
    return new InvalidInputError("Awards of start.gg tournaments cannot be proposed");
  }

  if (tournamentId !== "cup") {
    return new NotFoundError(`Tournament with id "${tournamentId}" not found`);
  }

  if (playerId !== "zen") {
    return new InvalidInputError(`${playerId} is not on the roster`);
  }

  return null;
};

type FailureKey =
  | "awards.createForTeam"
  | "awards.requireProposable"
  | "competitionDeletions.delete"
  | "pandascoreLinks.executeByPandascoreId"
  | "lineups.set"
  | "logos.discard"
  | "logos.upload"
  | "matches.deleteMatch"
  | "players.joinTeam"
  | "store.save"
  | "teams.delete"
  | "tournamentRosters.requireRoster"
  | "tournamentRosters.setRoster";

export const setupRosterProposalService = () => {
  const saved = new Map<string, RosterProposal>();
  const failures = new Map<FailureKey, Error>();
  let sequence = 0;

  const failNext = (key: FailureKey, error: Error) => {
    failures.set(key, error);
  };

  const throwIfFailing = (key: FailureKey) => {
    const error = failures.get(key);

    if (error) {
      failures.delete(key);

      throw error;
    }
  };

  const store = {
    findById: async (id) => saved.get(id) ?? null,
    list: async (status) => [...saved.values()].filter((p) => p.status === status),
    names: async () => ({ kc: "Karmine Corp", zen: "zen" }),
    save: async (proposal) => {
      throwIfFailing("store.save");

      if (proposal.id === "") {
        sequence += 1;
        proposal.id = `proposal-${sequence}`;
      }

      saved.set(proposal.id, proposal);
    },
  } satisfies RosterProposalStore;

  vi.spyOn(store, "names");

  const zen = Object.assign(new Player(), { id: "zen", name: "zen" });
  const kc = Object.assign(new Team(), { id: "kc", name: "Karmine Corp" });
  const kcCopy = Object.assign(new Team(), { id: "kc-copy", name: "Karmine Corp Esports" });
  const knownTeams = new Map([kc, kcCopy].map((team) => [team.id, team]));
  const mergedPlayers = new Map<string, Player>();

  const players = {
    create: async () => Object.assign(new Player(), { id: "new-player" }),
    findById: async (id: string) =>
      mergedPlayers.get(id) ?? (id === "zen" || id === "zen-dup" ? zen : null),
    joinTeam: async () => {
      throwIfFailing("players.joinTeam");

      return zen;
    },
    leaveTeam: async () => zen,
    update: async () => zen,
  };

  vi.spyOn(players, "create");
  vi.spyOn(players, "joinTeam");

  const teams = {
    create: async () => Object.assign(new Team(), { id: "new-team" }),
    delete: async (id: string) => {
      throwIfFailing("teams.delete");
      await teamGuard(id);
    },
    findById: async (id: string) => knownTeams.get(id) ?? null,
    requireDeletable: teamGuard,
    update: async () => kc,
  };

  vi.spyOn(teams, "delete");
  vi.spyOn(teams, "update");

  const matches = {
    deleteMatch: async (id: string) => {
      throwIfFailing("matches.deleteMatch");
      await matchGuard(id);
    },
    requireProposableDeletion: async (id: string) => {
      await matchGuard(id);

      if (id === "startgg-match") {
        throw new InvalidInputError("Deleting start.gg matches cannot be proposed");
      }
    },
  };

  vi.spyOn(matches, "deleteMatch");

  const viewerships = {
    requireProposable: async (owner: ViewershipOwner, input: Viewership) => {
      requireViewership(input);

      if (owner.id === "startgg-match") {
        throw new InvalidInputError("The viewership of a start.gg match cannot be proposed");
      }
    },
    set: async (_: ViewershipOwner, input: Viewership | null) => ({
      viewership: input && requireViewership(input),
    }),
  };

  vi.spyOn(viewerships, "set");

  const streams = {
    requireProposable: async (owner: StreamOwner, inputs: readonly StreamInput[]) => {
      if (owner.id === "startgg-match") {
        throw new InvalidInputError("Streams of a start.gg match cannot be proposed");
      }

      replaceStreams([], inputs, "manual");
    },
    set: async (_: StreamOwner, inputs: readonly StreamInput[], from: StreamEditSource) => ({
      inherited: [],
      streams: replaceStreams([], inputs, from),
    }),
  };

  vi.spyOn(streams, "set");

  const lineups = {
    requireProposable: async (matchId: string, inputs: readonly MatchLineupInput[]) => {
      if (matchId === "startgg-match") {
        throw new InvalidInputError("Lineups of a start.gg match cannot be proposed");
      }

      const playerIds = inputs.flatMap(({ playerIds: ids }) => ids);

      if (new Set(playerIds).size !== playerIds.length) {
        throw new InvalidInputError("A player appears twice in the match lineups");
      }
    },
    set: async () => {
      throwIfFailing("lineups.set");

      return { lineups: [], source: "manual" as const };
    },
  };

  vi.spyOn(lineups, "set");

  const circuits = {
    requireStageSettings: async (
      _: string,
      tournamentId: string,
      input: CircuitStageScaleInput,
    ) => {
      if (tournamentId === "missing-stage") {
        throw new NotFoundError(`Tournament with id "${tournamentId}" was not found.`);
      }

      return { finishes: [], regionTeamIds: [], worldwide: false, ...input };
    },
    setStageScale: async () => {},
  };

  vi.spyOn(circuits, "setStageScale");

  const teamAliases = {
    add: async () => new TeamAlias(),
    requireProposable: async (_teamId: string, input: { sourceUrl: string }) => {
      if (input.sourceUrl.includes("liquipedia")) {
        throw new InvalidInputError("Liquipedia is not an accepted source");
      }
    },
    update: async () => new TeamAlias(),
  };

  const tournamentRosters = {
    requireRoster: async (tournamentId: string, roster: { teamId: string }) => {
      throwIfFailing("tournamentRosters.requireRoster");

      if (tournamentId !== "rlcs-major") {
        throw new NotFoundError(`Tournament with id "${tournamentId}" was not found.`);
      }

      if (roster.teamId !== "kc") {
        throw new InvalidInputError(`Team "${roster.teamId}" is not a participant`);
      }
    },
    setRoster: async () => {
      throwIfFailing("tournamentRosters.setRoster");

      return Object.assign(new Tournament(), { id: "rlcs-major" });
    },
  };

  vi.spyOn(tournamentRosters, "setRoster");

  vi.spyOn(teamAliases, "add");
  vi.spyOn(teamAliases, "update");

  const seasons = {
    addAward: async () => ({
      awardType: "regional_mvp" as const,
      id: "season-award-1",
      player: { id: "zen", name: "zen", slug: "zen" },
      presentedBy: null,
      region: "Europe",
      sourceUrl: "https://x.com/RLEsports/status/1",
    }),
    requireAward: async (seasonId: string, input: { region?: string | null }) => {
      if (seasonId !== "season-1") {
        throw new NotFoundError("Season not found");
      }

      return {
        awardType: "regional_mvp" as const,
        presentedBy: null,
        region: input.region ?? null,
        sourceUrl: "https://x.com/RLEsports/status/1",
      };
    },
  };

  vi.spyOn(seasons, "addAward");

  const logos = {
    discard: async () => {
      throwIfFailing("logos.discard");
    },
    publish: async (pendingKey: string) => stored(pendingKey.slice("pending/".length)),
    upload: async (teamId: string, variant: string) => {
      throwIfFailing("logos.upload");

      return stored(`pending/teams/${teamId}/logo-${variant}-0123456789abcdef.webp`);
    },
  };

  vi.spyOn(logos, "discard");
  vi.spyOn(logos, "publish");
  vi.spyOn(logos, "upload");

  const contracts = {
    getContractsByPlayer: async () => [Object.assign(new Contract(), { id: "zen-kc" })],
    recordPeriod: async () => Object.assign(new Contract(), { id: "new-contract" }),
    revisePeriod: async () => Object.assign(new Contract(), { id: "zen-kc" }),
  };

  vi.spyOn(contracts, "recordPeriod");
  vi.spyOn(contracts, "revisePeriod");

  const merges = {
    mergePlayers: async () => ({ kept: zen, merged: zen }),
    mergeTeams: async (keptId: string, duplicateId: string) => ({
      kept: knownTeams.get(keptId) ?? kc,
      merged: knownTeams.get(duplicateId) ?? kcCopy,
      transfer: {
        stages: [
          { awards: 1, carried: ["roster" as const], matches: 2, tournamentId: "rlcs-major" },
        ],
      },
    }),
  };

  vi.spyOn(merges, "mergeTeams");

  const permissions: string[] = [];
  const staff = { allowed: true, permissions };

  const prizes = {
    requireProposablePrize: async (tournamentId: string, teamId: string) => {
      if (tournamentId !== "cup") {
        throw new NotFoundError(`Tournament "${tournamentId}" not found`);
      }

      if (teamId !== "kc") {
        throw new NotFoundError(`Team "${teamId}" has no prize`);
      }
    },
    requireProposableTournament: async (id: string) => {
      if (id === "startgg-cup") {
        throw new InvalidInputError(
          "Prize distributions of start.gg tournaments cannot be proposed",
        );
      }

      if (id !== "cup") {
        throw new NotFoundError(`Tournament with id "${id}" not found`);
      }
    },
    setDistribution: async () => emptyPrizes,
    updateEntry: async () => emptyPrizes,
  };

  vi.spyOn(prizes, "setDistribution");
  vi.spyOn(prizes, "updateEntry");

  const awards = {
    createForTeam: async () => {
      throwIfFailing("awards.createForTeam");

      return {
        awardType: "mvp" as const,
        id: "award-1",
        participant: { id: "part-kc" },
        player: { id: "zen", name: "zen", slug: "zen" },
        sourceUrl: null,
      };
    },
    requireProposable: async (tournamentId: string, _team: string, playerId: string) => {
      throwIfFailing("awards.requireProposable");

      const error = awardError(tournamentId, playerId);

      if (error) {
        throw error;
      }
    },
  };

  vi.spyOn(awards, "createForTeam");

  const rollingBack = {
    run: async <T>(work: (proposals: RosterProposalStore) => Promise<T>) => {
      const before = new Map(
        [...saved].map(([id, proposal]) => [
          id,
          Object.assign(new RosterProposal(), structuredClone(proposal)),
        ]),
      );

      try {
        return await work(store);
      } catch (error) {
        saved.clear();

        for (const [id, proposal] of before) {
          saved.set(id, proposal);
        }

        throw error;
      }
    },
  };

  const emptySummary = {
    awards: 0,
    circuitEntries: 0,
    comments: 0,
    events: 0,
    gameStats: 0,
    games: 0,
    lineups: 0,
    matches: 0,
    participants: 0,
    picks: 0,
    prizes: 0,
    replays: 0,
    stages: 1,
    statsImports: 0,
    streams: 0,
    viewerships: 0,
  };

  const competitionDeletions = {
    delete: async (target: { kind: "tournament" | "event"; id: string }) => {
      throwIfFailing("competitionDeletions.delete");
      await deletionGuard(target.id);

      return { eventId: "kickoff", removedEvent: target.kind === "event" };
    },
    requireProposable: async (target: { kind: "tournament" | "event"; id: string }) => {
      await deletionGuard(target.id);

      if (target.id === "startgg-cup") {
        throw new InvalidInputError("Deleting start.gg stages or events cannot be proposed");
      }

      return { ...emptySummary, matches: target.kind === "event" ? 46 : 12 };
    },
  };

  const pandascoreLinks = {
    executeByPandascoreId: async (pandascoreId: number, tournamentId?: string) => {
      throwIfFailing("pandascoreLinks.executeByPandascoreId");

      return {
        claimedMatches: 0,
        createdMatches: 0,
        kind: "imported",
        merged: null,
        tournament: Object.assign(new Tournament(), { id: tournamentId ?? "", pandascoreId }),
      } satisfies TournamentImport;
    },
  };

  vi.spyOn(pandascoreLinks, "executeByPandascoreId");
  vi.spyOn(competitionDeletions, "delete");
  vi.spyOn(competitionDeletions, "requireProposable");

  const service = new RosterProposalService(
    store,
    rollingBack,
    players,
    teams,
    contracts,
    merges,
    {
      hasAnyPermission: async (_: string, required: string[]) => {
        staff.permissions.push(...required);

        return staff.allowed;
      },
    },
    prizes,
    awards,
    logos,
    matches,
    streams,
    lineups,
    viewerships,
    circuits,
    teamAliases,
    seasons,
    tournamentRosters,
    competitionDeletions,
    pandascoreLinks,
  );

  return {
    awards,
    circuits,
    competitionDeletions,
    contracts,
    failNext,
    lineups,
    logos,
    matches,
    mergedPlayers,
    merges,
    pandascoreLinks,
    players,
    prizes,
    saved,
    seasons,
    service,
    staff,
    store,
    streams,
    teamAliases,
    teams,
    tournamentRosters,
    viewerships,
  };
};
