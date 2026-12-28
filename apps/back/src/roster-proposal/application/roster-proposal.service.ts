import type {
  PrizeEntry,
  ProposedPrizeEntry,
  RosterChange,
  RosterProposalStatus,
  TeamLogoVariant,
} from "@sarpbc/types";
import { isAcceptedDataSourceUrl, requiredPermission } from "@sarpbc/utils";
import { mapSequentially } from "../../common/application/sequentially";
import {
  REFUSED_DATA_SOURCE_MESSAGE,
  isRedistributable,
  sourceFromUrl,
} from "../../common/domain/data-source";
import { ForbiddenError } from "../../common/domain/errors/forbidden-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { nonBlank } from "../../common/domain/text";
import type { ContractService } from "../../roster/application/contract.service";
import type { PlayerService } from "../../roster/application/player.service";
import type { RosterMergeService } from "../../roster/application/roster-merge.service";
import type { TeamLogoService } from "../../roster/application/team-logo.service";
import type { TeamService } from "../../roster/application/team.service";
import type { TeamAliasService } from "../../roster/application/team-alias.service";
import { teamLogoField } from "../../roster/domain/team-logo";
import { RosterProposal } from "../domain/roster-proposal";
import {
  REFERENCEABLE_KINDS,
  isProposalRef,
  isReferenceable,
  proposalRef,
  proposalRefId,
} from "../domain/proposal-ref";
import type { UserService } from "../../user/application/user.service";
import type { MatchService } from "../../tournament/application/match/match.service";
import type { MatchLineupService } from "../../tournament/application/match/match-lineup.service";
import type { PlayerAwardService } from "../../tournament/application/player-award.service";
import type { StreamService } from "../../tournament/application/stream.service";
import type { ManualTournamentService } from "../../tournament/application/manual-tournament.service";
import type { CompetitionDeletionService } from "../../tournament/application/competition-deletion.service";
import type { SyncPandascoreTournamentUseCase } from "../../tournament/application/sync/sync-pandascore-tournament.use-case";
import type { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";
import { assertPrizeDistribution } from "../../tournament/domain/prize-distribution";
import type { RosterProposalTransaction, RosterProposalStore } from "./ports";
import {
  acceptsProposalRefs,
  referencedProposalIds,
  referencesOf,
  rewriteEntityIds,
} from "./roster-change-references";
import type { RosterReferences } from "./roster-change-references";

type Kind = RosterChange["kind"];

type ChangeMap = { [K in Kind]: Extract<RosterChange, { kind: K }> };

type KindHandlers = {
  [K in Kind]: {
    check?: (change: ChangeMap[K], sourceUrl: string) => Promise<void>;
    apply: (
      change: ChangeMap[K],
      sourceUrl: string,
      reviewerId: string,
      record: (applied: ChangeMap[K]) => void,
    ) => Promise<string>;
  };
};

const check = async <K extends Kind>(
  handlers: KindHandlers,
  kind: K,
  change: ChangeMap[K],
  sourceUrl: string,
) => {
  await handlers[kind].check?.(change, sourceUrl);
};

const apply = async <K extends Kind>(
  handlers: KindHandlers,
  kind: K,
  change: ChangeMap[K],
  sourceUrl: string,
  reviewerId: string,
  record: (applied: ChangeMap[K]) => void,
) => await handlers[kind].apply(change, sourceUrl, reviewerId, record);

type SummarizedKind = "delete_tournament" | "delete_event";

type MergeKind = "merge_teams" | "delete_team";

type Unsummarized<Change> = Change extends { kind: SummarizedKind }
  ? Omit<Change, "summary">
  : Change extends { kind: MergeKind }
    ? Omit<Change, "transfer">
    : Change;

/** A change as proposed: the service computes a deletion's summary and records a merge's transfer itself. */
export type ProposedChange = Unsummarized<RosterChange>;

const after = async (work: Promise<unknown>, id: string) => {
  await work;

  return id;
};

const idOf = async (created: Promise<{ id: string }>) => {
  const { id } = await created;

  return id;
};

const keptIdOf = async (merged: Promise<{ kept: { id: string } }>) => {
  const { kept } = await merged;

  return kept.id;
};

const sourcedPrizes = (prizes: ProposedPrizeEntry[], sourceUrl: string) =>
  prizes.map((prize) => ({ ...prize, sourceUrl })) satisfies PrizeEntry[];

const requireCurrent = (noun: "Player" | "Team", id: string, found: { id: string } | null) => {
  if (!found) {
    throw new NotFoundError(`${noun} with id "${id}" not found`);
  }

  if (found.id !== id) {
    throw new InvalidInputError(`${noun} "${id}" was merged into "${found.id}"; use that id`);
  }
};

export interface RosterProposalList {
  proposals: RosterProposal[];
  names: Record<string, string>;
}

type Players = Pick<
  PlayerService,
  "findById" | "create" | "update" | "joinTeam" | "leaveTeam" | "assertSlugAvailable"
>;

type Teams = Pick<TeamService, "findById" | "create" | "update" | "requireDeletable" | "delete">;

type Contracts = Pick<ContractService, "getContractsByPlayer" | "recordPeriod" | "revisePeriod">;

type Merges = Pick<RosterMergeService, "mergePlayers" | "mergeTeams">;

type Staff = Pick<UserService, "hasAnyPermission">;

type Prizes = Pick<
  TournamentPrizeService,
  "requireProposableTournament" | "requireProposablePrize" | "setDistribution" | "updateEntry"
>;

type Awards = Pick<PlayerAwardService, "requireProposable" | "createForTeam">;

type Logos = Pick<TeamLogoService, "upload" | "publish" | "discard">;

type Matches = Pick<MatchService, "requireProposableDeletion" | "deleteMatch">;

type Streams = Pick<StreamService, "requireProposable" | "set">;

type Lineups = Pick<MatchLineupService, "requireProposable" | "set">;

type TeamAliases = Pick<TeamAliasService, "requireProposable" | "add" | "update">;

type TournamentRosters = Pick<ManualTournamentService, "requireRoster" | "setRoster">;

type CompetitionDeletions = Pick<CompetitionDeletionService, "requireProposable" | "delete">;

export interface TeamLogoProposal {
  teamId: string;
  variant: TeamLogoVariant;
  imageUrl: string;
}

type PandascoreLinks = Pick<SyncPandascoreTournamentUseCase, "executeByPandascoreId">;

const resolveRefs = async (proposals: RosterProposalStore, change: RosterChange) => {
  const references = referencesOf(change);
  const entityIds = new Map<string, string>();
  const pending: RosterProposal[] = [];
  const referenced = referencedProposalIds(change);

  if (referenced.length > 0 && !acceptsProposalRefs(change.kind)) {
    throw new InvalidInputError(
      `A ${change.kind} proposal cannot name a player or team that is still only proposed.`,
    );
  }

  await mapSequentially(referenced, async (id) => {
    const dependency = await proposals.findById(id);

    if (!dependency) {
      throw new NotFoundError(`Roster proposal "${id}" not found`);
    }

    if (!isReferenceable(dependency.change.kind)) {
      throw new InvalidInputError(
        `Proposal ${id} is a ${dependency.change.kind} proposal; only create_player and create_team proposals can be referenced.`,
      );
    }

    const field = REFERENCEABLE_KINDS[dependency.change.kind];
    const ref = proposalRef(id);

    const misplaced = Object.entries(references).some(
      ([kind, ids]) => kind !== field && (ids ?? []).includes(ref),
    );

    if (misplaced || !(references[field] ?? []).includes(ref)) {
      throw new InvalidInputError(
        `Proposal ${id} creates a ${field === "players" ? "player" : "team"}; reference it only where one is expected.`,
      );
    }

    if (dependency.status === "rejected") {
      throw new InvalidInputError(`Proposal ${id} was rejected, so it creates nothing.`);
    }

    if (dependency.status === "applied" && dependency.entityId !== null) {
      entityIds.set(id, dependency.entityId);
    } else {
      pending.push(dependency);
    }
  });

  const resolved = rewriteEntityIds(change, (id) => {
    const proposalId = proposalRefId(id);

    return proposalId === null ? id : (entityIds.get(proposalId) ?? id);
  });

  return { change: resolved, pending };
};

const LIST_LIMIT = 500;

const concrete = (ids: readonly string[]) => [...new Set(ids)].filter((id) => !isProposalRef(id));

const createdName = (change: RosterChange) =>
  "name" in change ? (change.name ?? change.kind) : change.kind;

const describeDependency = ({ id, change }: RosterProposal) =>
  `the ${change.kind} proposal "${createdName(change)}" (${id})`;

export class RosterProposalService {
  constructor(
    private readonly store: RosterProposalStore,
    private readonly transaction: RosterProposalTransaction,
    private readonly players: Players,
    private readonly teams: Teams,
    private readonly contracts: Contracts,
    private readonly merges: Merges,
    private readonly staff: Staff,
    private readonly prizes: Prizes,
    private readonly awards: Awards,
    private readonly logos: Logos,
    private readonly matches: Matches,
    private readonly streams: Streams,
    private readonly lineups: Lineups,
    private readonly teamAliases: TeamAliases,
    private readonly tournamentRosters: TournamentRosters,
    private readonly competitionDeletions: CompetitionDeletions,
    private readonly pandascoreLinks: PandascoreLinks,
  ) {}

  async propose(proposed: ProposedChange, sourceUrl: string, proposedById: string) {
    if (sourceUrl !== "" && !isAcceptedDataSourceUrl(sourceUrl)) {
      throw new InvalidInputError(REFUSED_DATA_SOURCE_MESSAGE);
    }

    const { change, pending } = await resolveRefs(this.store, await this.summarized(proposed));

    await this.requireReferences(change);

    // WARNING: a check reads the entities a change names; one still to be created is checked on approval.
    if (pending.length === 0) {
      await check(this.handlers(), change.kind, change, sourceUrl);
    }

    const proposal: RosterProposal = Object.assign(new RosterProposal(), {
      change,
      proposedById,
      sourceUrl,
    });

    await this.store.save(proposal);

    return proposal;
  }

  async proposeTeamLogo(
    { teamId, variant, imageUrl }: TeamLogoProposal,
    sourceUrl: string,
    proposedById: string,
  ) {
    requireCurrent("Team", teamId, await this.teams.findById(teamId));
    const logo = await this.logos.upload(teamId, variant, imageUrl);

    try {
      return await this.propose(
        {
          imageUrl,
          kind: "upload_team_logo",
          logoKey: logo.key,
          logoUrl: logo.url,
          teamId,
          variant,
        },
        sourceUrl,
        proposedById,
      );
    } catch (error) {
      await this.logos.discard(logo.key);
      throw error;
    }
  }

  async list(status: RosterProposalStatus) {
    const proposals = await this.store.list(status, LIST_LIMIT);
    const dependencies = await this.referencedProposals(proposals);

    const references: RosterReferences[] = [
      ...proposals.map(({ change }) => referencesOf(change)),
      ...dependencies.flatMap(({ change, entityId }) =>
        entityId !== null && isReferenceable(change.kind)
          ? [{ [REFERENCEABLE_KINDS[change.kind]]: [entityId] }]
          : [],
      ),
    ];

    const ids = (kind: keyof RosterReferences) =>
      concrete(references.flatMap((referenced) => referenced[kind] ?? []));

    const names = await this.store.names({
      events: ids("events"),
      matches: ids("matches"),
      players: ids("players"),
      teams: ids("teams"),
      tournaments: ids("tournaments"),
      users: [
        ...new Set(
          proposals.flatMap(({ proposedById }) => (proposedById === null ? [] : [proposedById])),
        ),
      ],
    });

    for (const { id, change, entityId } of dependencies) {
      names[proposalRef(id)] =
        (entityId === null ? undefined : names[entityId]) ?? createdName(change);
    }

    return { names, proposals };
  }

  async approve(id: string, reviewerId: string) {
    return await this.transaction.run(async (proposals) => {
      const proposal = await this.reviewable(proposals, id, reviewerId);
      const deferred = referencedProposalIds(proposal.change).length > 0;
      const { change: resolved, pending } = await resolveRefs(proposals, proposal.change);

      if (pending.length > 0) {
        throw new InvalidInputError(
          `Approve ${pending.map(describeDependency).join(" and ")} first: this proposal names what it creates.`,
        );
      }

      proposal.change = resolved;
      // WARNING: a merge approved since the proposal would leave the change on a redirect record.
      await this.requireReferences(proposal.change);

      if (deferred) {
        await check(this.handlers(), proposal.change.kind, proposal.change, proposal.sourceUrl);
      }

      proposal.approve(reviewerId, new Date());

      if (proposal.change.kind === "upload_team_logo") {
        const published = await this.logos.publish(proposal.change.logoKey);
        proposal.change = { ...proposal.change, logoKey: published.key, logoUrl: published.url };
      }

      const { change, sourceUrl } = proposal;
      proposal.entityId = await apply(
        this.handlers(),
        change.kind,
        change,
        sourceUrl,
        reviewerId,
        (applied) => {
          proposal.change = applied;
        },
      );
      await proposals.save(proposal);

      return proposal;
    });
  }

  async reject(id: string, reviewerId: string) {
    return await this.transaction.run(async (proposals) => {
      const proposal = await this.reviewable(proposals, id, reviewerId);

      // WARNING: rejecting a proposal rejects its dependents, which a bulk rejection may name again.
      if (proposal.status === "rejected") {
        return proposal;
      }

      const at = new Date();
      await this.rejectOne(proposals, proposal, reviewerId, at);

      const rejectDependents = async (rejectedIds: string[]): Promise<void> => {
        const referencing = await proposals.pendingReferencing(rejectedIds);
        const dependents = referencing.filter(({ status }) => status === "pending");

        if (dependents.length === 0) {
          return;
        }

        await mapSequentially(dependents, async (dependent) => {
          await this.rejectOne(proposals, dependent, reviewerId, at);
        });
        await rejectDependents(dependents.map((dependent) => dependent.id));
      };

      await rejectDependents([proposal.id]);

      return proposal;
    });
  }

  private async rejectOne(
    proposals: RosterProposalStore,
    proposal: RosterProposal,
    reviewerId: string,
    at: Date,
  ) {
    proposal.reject(reviewerId, at);

    if (proposal.change.kind === "upload_team_logo") {
      await this.logos.discard(proposal.change.logoKey);
    }

    await proposals.save(proposal);
  }

  private async referencedProposals(listed: RosterProposal[]) {
    const byId = new Map(listed.map((proposal) => [proposal.id, proposal]));
    const ids = [...new Set(listed.flatMap(({ change }) => referencedProposalIds(change)))];

    const found = await mapSequentially(
      ids,
      async (id) => byId.get(id) ?? (await this.store.findById(id)),
    );

    return found.filter((proposal) => proposal !== null);
  }

  private async reviewable(proposals: RosterProposalStore, id: string, reviewerId: string) {
    const proposal = await proposals.findById(id);

    if (!proposal) {
      throw new NotFoundError(`Roster proposal "${id}" not found`);
    }

    const permission = requiredPermission(proposal.change);

    if (!(await this.staff.hasAnyPermission(reviewerId, [permission]))) {
      throw new ForbiddenError(`Reviewing this proposal requires ${permission}`);
    }

    return proposal;
  }

  private async summarized(change: ProposedChange) {
    if (change.kind === "delete_tournament") {
      const target = { id: change.tournamentId, kind: "tournament" } as const;

      return {
        ...change,
        summary: await this.competitionDeletions.requireProposable(target),
      } satisfies RosterChange;
    }

    if (change.kind === "delete_event") {
      const target = { id: change.eventId, kind: "event" } as const;

      return {
        ...change,
        summary: await this.competitionDeletions.requireProposable(target),
      } satisfies RosterChange;
    }

    return change satisfies RosterChange;
  }

  private handlers() {
    return {
      add_player_to_team: {
        apply: async ({ playerId, teamId, effectiveDate, contractRole }, sourceUrl) =>
          await after(
            this.players.joinTeam(playerId, {
              effectiveDate,
              role: contractRole,
              sourceUrl,
              teamId,
            }),
            playerId,
          ),
      },
      add_team_alias: {
        apply: async ({ teamId, alias }, sourceUrl) =>
          await after(this.teamAliases.add(teamId, { ...alias, sourceUrl }), teamId),
        check: async ({ teamId, alias }, sourceUrl) => {
          await this.teamAliases.requireProposable(teamId, { ...alias, sourceUrl });
        },
      },
      award_player: {
        apply: async ({ tournamentId, teamId, playerId, awardType }, sourceUrl) =>
          await idOf(
            this.awards.createForTeam(tournamentId, teamId, playerId, awardType, sourceUrl),
          ),
        check: async ({ tournamentId, teamId, playerId }) => {
          await this.awards.requireProposable(tournamentId, teamId, playerId);
        },
      },
      create_contract: {
        apply: async ({ playerId, teamId, startDate, endDate, contractRole }, sourceUrl) =>
          await idOf(
            this.contracts.recordPeriod(playerId, {
              endDate,
              role: contractRole,
              sourceUrl,
              startDate,
              teamId,
            }),
          ),
      },
      create_player: {
        apply: async (change, sourceUrl) => {
          const { id } = await this.players.create({
            name: change.name,
            nationality: change.nationality,
            source: sourceFromUrl(sourceUrl),
            sourceUrl: nonBlank(sourceUrl),
            status: change.status,
          });

          if (change.teamId !== undefined) {
            await this.players.joinTeam(id, {
              effectiveDate: change.effectiveDate,
              role: change.contractRole,
              sourceUrl,
              teamId: change.teamId,
            });
          }

          return id;
        },
      },
      create_team: {
        apply: async ({ name, location, imageUrl }, sourceUrl) =>
          await idOf(
            this.teams.create({
              imageUrl,
              location,
              name,
              source: sourceFromUrl(sourceUrl),
              sourceUrl: nonBlank(sourceUrl),
            }),
          ),
      },
      delete_event: {
        apply: async ({ eventId }, _sourceUrl, reviewerId) =>
          await after(
            this.competitionDeletions.delete({ id: eventId, kind: "event" }, reviewerId),
            eventId,
          ),
      },
      delete_match: {
        apply: async ({ matchId }) => await after(this.matches.deleteMatch(matchId), matchId),
        check: async ({ matchId }) => {
          await this.matches.requireProposableDeletion(matchId);
        },
      },
      delete_team: {
        apply: async (change, _sourceUrl, _reviewerId, record) => {
          const { teamId, mergeIntoTeamId } = change;

          if (mergeIntoTeamId === undefined || mergeIntoTeamId === "") {
            return await after(this.teams.delete(teamId), teamId);
          }

          const { kept, transfer } = await this.merges.mergeTeams(mergeIntoTeamId, teamId);
          record({ ...change, transfer });

          return kept.id;
        },
        check: async ({ teamId, mergeIntoTeamId }) => {
          if (mergeIntoTeamId === teamId) {
            throw new InvalidInputError("A team cannot be merged into itself");
          }

          if (mergeIntoTeamId === undefined) {
            await this.teams.requireDeletable(teamId);
          }
        },
      },
      delete_tournament: {
        apply: async ({ tournamentId }, _sourceUrl, reviewerId) =>
          await after(
            this.competitionDeletions.delete({ id: tournamentId, kind: "tournament" }, reviewerId),
            tournamentId,
          ),
      },
      link_pandascore: {
        apply: async ({ pandascoreId, tournamentId }) => {
          const outcome = await this.pandascoreLinks.executeByPandascoreId(
            pandascoreId,
            tournamentId,
          );

          return outcome.kind === "imported" ? outcome.tournament.id : tournamentId;
        },
      },
      merge_players: {
        apply: async ({ keptId, duplicateId }) =>
          await keptIdOf(this.merges.mergePlayers(keptId, duplicateId)),
      },
      merge_teams: {
        apply: async (change, _sourceUrl, _reviewerId, record) => {
          const { kept, transfer } = await this.merges.mergeTeams(
            change.keptId,
            change.duplicateId,
          );

          record({ ...change, transfer });

          return kept.id;
        },
      },
      remove_player_from_team: {
        apply: async ({ playerId, teamId, effectiveDate, status }, sourceUrl) =>
          await after(
            this.players.leaveTeam(playerId, { effectiveDate, sourceUrl, status, teamId }),
            playerId,
          ),
      },
      set_event_streams: {
        apply: async ({ eventId, streams }, sourceUrl) =>
          await after(
            this.streams.set({ id: eventId, kind: "event" }, streams, sourceFromUrl(sourceUrl)),
            eventId,
          ),
        check: async ({ eventId, streams }) => {
          await this.streams.requireProposable({ id: eventId, kind: "event" }, streams);
        },
      },
      set_match_lineups: {
        apply: async ({ matchId, lineups }) =>
          await after(this.lineups.set(matchId, lineups), matchId),
        check: async ({ matchId, lineups }, sourceUrl) => {
          if (!isRedistributable(sourceFromUrl(sourceUrl))) {
            throw new InvalidInputError("Lineups sourced from start.gg cannot be proposed");
          }

          await this.lineups.requireProposable(matchId, lineups);
        },
      },
      set_match_streams: {
        apply: async ({ matchId, streams }, sourceUrl) =>
          await after(
            this.streams.set({ id: matchId, kind: "match" }, streams, sourceFromUrl(sourceUrl)),
            matchId,
          ),
        check: async ({ matchId, streams }) => {
          await this.streams.requireProposable({ id: matchId, kind: "match" }, streams);
        },
      },
      set_tournament_prizes: {
        apply: async ({ tournamentId, prizes }, sourceUrl) =>
          await after(
            this.prizes.setDistribution(tournamentId, sourcedPrizes(prizes, sourceUrl)),
            tournamentId,
          ),
        check: async ({ tournamentId, prizes }, sourceUrl) => {
          assertPrizeDistribution(sourcedPrizes(prizes, sourceUrl));
          await this.prizes.requireProposableTournament(tournamentId);
        },
      },
      set_tournament_roster: {
        apply: async ({ tournamentId, teamId, playerIds }, sourceUrl) =>
          await after(
            this.tournamentRosters.setRoster(tournamentId, { playerIds, sourceUrl, teamId }),
            tournamentId,
          ),
        check: async ({ tournamentId, teamId, playerIds }) => {
          await this.tournamentRosters.requireRoster(tournamentId, { playerIds, teamId });
        },
      },
      set_tournament_streams: {
        apply: async ({ tournamentId, streams }, sourceUrl) =>
          await after(
            this.streams.set(
              { id: tournamentId, kind: "tournament" },
              streams,
              sourceFromUrl(sourceUrl),
            ),
            tournamentId,
          ),
        check: async ({ tournamentId, streams }) => {
          await this.streams.requireProposable({ id: tournamentId, kind: "tournament" }, streams);
        },
      },
      update_contract: {
        apply: async (
          { contractId, playerId, teamId, startDate, endDate, contractRole },
          sourceUrl,
        ) =>
          await idOf(
            this.contracts.revisePeriod(playerId, contractId, {
              endDate,
              role: contractRole,
              sourceUrl,
              startDate,
              teamId,
            }),
          ),
        check: async ({ playerId, contractId }) => {
          const career = await this.contracts.getContractsByPlayer(playerId);

          if (!career.some((contract) => contract.id === contractId)) {
            throw new NotFoundError(
              `Contract "${contractId}" does not belong to player "${playerId}"`,
            );
          }
        },
      },
      update_player: {
        apply: async ({ playerId, name, nationality, slug, status }, sourceUrl) =>
          await idOf(
            this.players.update(playerId, {
              name,
              nationality,
              slug,
              sourceUrl: nonBlank(sourceUrl),
              status,
            }),
          ),
        check: async ({ playerId, slug }) => {
          if (slug !== undefined) {
            await this.players.assertSlugAvailable(playerId, slug);
          }
        },
      },
      update_team: {
        apply: async ({ teamId, name, location, imageUrl, active }, sourceUrl) =>
          await idOf(
            this.teams.update(teamId, {
              active,
              imageUrl,
              location,
              name,
              sourceUrl: nonBlank(sourceUrl),
            }),
          ),
      },
      update_team_alias: {
        apply: async ({ teamId, aliasId, alias }, sourceUrl) =>
          await after(this.teamAliases.update(teamId, aliasId, { ...alias, sourceUrl }), teamId),
        check: async ({ teamId, aliasId, alias }, sourceUrl) => {
          await this.teamAliases.requireProposable(teamId, { ...alias, sourceUrl }, aliasId);
        },
      },
      update_tournament_prize: {
        apply: async ({ tournamentId, teamId, patch }, sourceUrl) =>
          await after(
            this.prizes.updateEntry(tournamentId, teamId, patch, sourceUrl),
            tournamentId,
          ),
        check: async ({ tournamentId, teamId, patch }) => {
          await this.prizes.requireProposablePrize(tournamentId, teamId, patch);
        },
      },
      upload_team_logo: {
        apply: async ({ teamId, variant, logoUrl }) =>
          await idOf(this.teams.update(teamId, { [teamLogoField(variant)]: logoUrl })),
      },
    } satisfies KindHandlers;
  }

  private async requireReferences(change: RosterChange) {
    const { players = [], teams = [] } = referencesOf(change);

    await mapSequentially(concrete(players), async (id) => {
      requireCurrent("Player", id, await this.players.findById(id));
    });
    await mapSequentially(concrete(teams), async (id) => {
      requireCurrent("Team", id, await this.teams.findById(id));
    });
  }
}
