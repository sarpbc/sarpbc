import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, winnerFromResults } from "@sarpbc/utils";
import { isRedistributable } from "../../../common/domain/data-source";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import type { EntityRef } from "../../../common/domain/entity-ref";
import type { MatchBlockSelector, TeamLogos } from "@sarpbc/types";
import { Match, matchPublicSlug } from "../../domain/match";
import { assertMatchDeletable } from "../../domain/match-deletion";
import type { MatchListKind, MatchListQueryOptions } from "./match-list-filters";
import { findMatchBlocks } from "./match-blocks";
import { buildHeadToHead } from "./match-head-to-head";
import type { CompetitionAfterCommit } from "../after-commit";
import type { CompetitionTransaction, MatchQueries, MatchWriter } from "../ports";
import type { EmptyBracketInput, ManualMatchInput, UpdateMatchInput } from "../inputs";
import type { MatchVodInput, MatchVodLink } from "../../domain/match-vod";
import {
  createEmptyBracketInTransaction,
  createMatchInTransaction,
  setGameVodsInTransaction,
  setForfeitInTransaction,
  setSourceInTransaction,
  setVodsInTransaction,
  setWinnerInTransaction,
  updateMatchInTransaction,
} from "./write-match";

const RECENT_FORM_LIMIT = 5;

interface TeamFormMatchEntry {
  id: string;
  publicId: number;
  slug: string;
  beginAt?: Date | null;
  endAt?: Date | null;
  opponent: TeamLogos & { id: string; name: string; slug?: string | null };
  score: { team: number | null; opponent: number | null };
  outcome: "win" | "loss" | null;
}

const formWinner = (match: Match, teamId: string, sideId: string, otherId: string) => {
  const winnerTeamId = match.winner?.team?.id;

  if (winnerTeamId !== undefined && winnerTeamId !== "") {
    return winnerTeamId === teamId ? sideId : otherId;
  }

  if (match.participants.length !== 2) {
    return null;
  }

  return winnerFromResults(
    match.results
      .filter((r) => r.participant.id === sideId || r.participant.id === otherId)
      .map((r) => ({ participantId: r.participant.id, score: r.score })),
  );
};

const outcomeOf = (winnerId: string | null, sideId: string) => {
  if (winnerId === null) {
    return null;
  }

  return winnerId === sideId ? "win" : "loss";
};

const toTeamFormEntry = (match: Match, teamId: string) => {
  const { participants, results } = match;
  const side = participants.find((p) => p.team?.id === teamId);
  const other = participants.find((p) => p.team?.id !== teamId);
  const opponent = other?.team;

  if (!side || !other || !opponent) {
    return null;
  }

  const scoreOf = (participantId: string) =>
    results.find((r) => r.participant.id === participantId)?.score ?? null;

  const winnerId = formWinner(match, teamId, side.id, other.id);

  return {
    beginAt: match.beginAt,
    endAt: match.endAt,
    id: match.id,
    opponent: {
      darkModeImageUrl: opponent.darkModeImageUrl,
      id: opponent.id,
      imageUrl: opponent.imageUrl,
      logoDarkUrl: opponent.logoDarkUrl,
      logoLightUrl: opponent.logoLightUrl,
      name: opponent.name,
      slug: opponent.slug,
    },
    outcome: outcomeOf(winnerId, side.id),
    publicId: match.publicId,
    score: { opponent: scoreOf(other.id), team: scoreOf(side.id) },
    slug: matchPublicSlug(match),
  } satisfies TeamFormMatchEntry;
};

const loadMatch = async (matches: MatchWriter, id: string) => {
  const match = await matches.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  return match;
};

const assertDeletable = async (matches: MatchWriter, match: Match) => {
  assertMatchDeletable(match, await matches.references(match.id));
};

export class MatchService {
  constructor(
    private readonly reads: MatchQueries,
    private readonly transaction: CompetitionTransaction,
    private readonly afterCommit: CompetitionAfterCommit,
  ) {}

  async list(
    kind: MatchListKind,
    { limit = DEFAULT_PAGE_SIZE, ...options }: MatchListQueryOptions = {},
  ) {
    return await this.reads.list(kind, { ...options, limit: Math.min(limit, MAX_PAGE_SIZE) });
  }

  async findBlocks(blocks: readonly MatchBlockSelector[]) {
    return await findMatchBlocks(this.reads, blocks);
  }

  async findRecentlyEnded({
    limit = 100,
    minutesAgo = 15,
  }: {
    limit?: number;
    minutesAgo?: number;
  } = {}) {
    return await this.reads.recentlyEnded({ limit, minutesAgo });
  }

  async findDetail(ref: EntityRef) {
    const match = await this.reads.detail(ref);

    if (!match) {
      throw new NotFoundError(
        "This match could not be found. Check the link or browse matches from the homepage.",
      );
    }

    return match;
  }

  async findContext(match: Match) {
    const [teamForms, headToHead] = await Promise.all([
      this.buildTeamForms(match),
      this.buildHeadToHead(match),
    ]);

    return { headToHead, teamForms };
  }

  private async buildHeadToHead(match: Match) {
    const [teamA, teamB] = match.participants.map((participant) => participant.team);

    if (match.participants.length !== 2 || !teamA || !teamB) {
      return null;
    }

    const historicalMatches = await this.reads.betweenTeams({
      excludeMatchId: match.id,
      limit: 20,
      teamAId: teamA.id,
      teamBId: teamB.id,
    });

    return buildHeadToHead(historicalMatches, teamA.id, teamB.id);
  }

  private async buildTeamForms(match: Match) {
    const forms = await Promise.all(
      match.participants
        .flatMap(({ team }) => (team ? [team.id] : []))
        .map(async (teamId) => {
          const recent = await this.reads.recentByTeam({
            excludeMatchId: match.id,
            limit: RECENT_FORM_LIMIT,
            teamId,
          });

          const entries = recent.flatMap(
            (recentMatch) => toTeamFormEntry(recentMatch, teamId) ?? [],
          );

          const count = (outcome: "win" | "loss") =>
            entries.filter((entry) => entry.outcome === outcome).length;

          return [
            teamId,
            { recent: entries, record: { losses: count("loss"), wins: count("win") } },
          ] as const;
        }),
    );

    return Object.fromEntries(forms);
  }

  async createMatch(tournamentId: string, input: ManualMatchInput) {
    return await this.settled(
      await this.write(
        async (matches) => await createMatchInTransaction(matches, tournamentId, input),
      ),
    );
  }
  async createEmptyBracket(tournamentId: string, input: EmptyBracketInput) {
    const written = await this.write(
      async (matches) => await createEmptyBracketInTransaction(matches, tournamentId, input),
    );

    await this.afterCommit.settle({ tournamentIds: [tournamentId] });

    return await this.reads.byIds(written.map((match) => match.id));
  }
  async setMatchWinner(matchId: string, winnerId: string) {
    return await this.settled(
      await this.write(async (matches) => await setWinnerInTransaction(matches, matchId, winnerId)),
    );
  }
  async updateMatch(matchId: string, input: UpdateMatchInput) {
    return await this.settled(
      await this.write(async (matches) => await updateMatchInTransaction(matches, matchId, input)),
    );
  }
  async setVods(matchId: string, vods: readonly MatchVodInput[]) {
    return await this.committed(
      await this.write(async (matches) => await setVodsInTransaction(matches, matchId, vods)),
    );
  }
  async setSource(matchId: string, sourceUrl: string | null) {
    const match = await this.committed(
      await this.write(
        async (matches) => await setSourceInTransaction(matches, matchId, sourceUrl),
      ),
    );

    await this.afterCommit.settle({ tournamentIds: [match.tournament.id] });

    return match;
  }
  /** A forfeit is staff data, so it applies to PandaScore matches too. */
  async setForfeit(matchId: string, forfeitedById: string | null, sourceUrl?: string | null) {
    return await this.settled(
      await this.write(
        async (matches) =>
          await setForfeitInTransaction(matches, matchId, forfeitedById, sourceUrl),
      ),
    );
  }
  async setGameVods(matchId: string, game: number, links: readonly MatchVodLink[]) {
    return await this.committed(
      await this.write(
        async (matches) => await setGameVodsInTransaction(matches, matchId, game, links),
      ),
    );
  }
  async requireProposableDeletion(id: string) {
    await this.write(async (matches) => {
      const match = await loadMatch(matches, id);

      if (!isRedistributable(match.source) || !isRedistributable(match.tournament.source)) {
        throw new InvalidInputError("Deleting start.gg matches cannot be proposed");
      }

      await assertDeletable(matches, match);
    });
  }
  async deleteMatch(id: string) {
    const tournamentId = await this.write(async (matches) => {
      const match = await loadMatch(matches, id);
      await assertDeletable(matches, match);
      await matches.remove(id);

      return match.tournament.id;
    });

    await this.afterCommit.settle({ tournamentIds: [tournamentId] });
  }
  async find(id: string) {
    return await this.reads.detail({ kind: "id", value: id });
  }
  private async write<T>(work: (matches: MatchWriter) => Promise<T>) {
    return await this.transaction.run(async ({ matches }) => await work(matches));
  }
  private async committed({ id }: Match) {
    const match = await this.find(id);

    if (!match) {
      throw new NotFoundError("Match not found");
    }

    return match;
  }
  private async settled(written: Match) {
    const match = await this.committed(written);
    await this.afterCommit.settle({
      decidedMatchIds: match.isDecided() ? [match.id] : [],
      tournamentIds: [match.tournament.id],
    });

    return match;
  }
  async getMatchesByPlayer(id: string) {
    return await this.reads.byPlayer(id);
  }
  async getMatchesByTeam(id: string) {
    return await this.reads.byTeam(id);
  }
  async getMatchesByTournament(id: string) {
    return await this.reads.byTournament(id);
  }
}
