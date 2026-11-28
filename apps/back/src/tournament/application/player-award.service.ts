import type { PlayerAwardType } from "@sarpbc/types";
import { parseDataSourceUrl } from "../../common/domain/data-source";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { AwardParticipantRef, AwardQueries, AwardTransaction, AwardWriter } from "./ports";

const requireEligibleAward = async (
  awards: AwardWriter,
  tournamentId: string,
  participantRef: AwardParticipantRef,
  playerId: string,
) => {
  const { tournament, participant, player } = await awards.context(
    tournamentId,
    participantRef,
    playerId,
  );

  if (!tournament) {
    throw new NotFoundError(`Tournament with id "${tournamentId}" not found`);
  }

  if (!participant) {
    throw new NotFoundError(
      `Tournament participant ${
        "participantId" in participantRef
          ? `with id "${participantRef.participantId}"`
          : `for team "${participantRef.teamId}"`
      } was not found for this tournament`,
    );
  }

  if (!player) {
    throw new NotFoundError(`Player with id "${playerId}" not found`);
  }

  if (!participant.playerIds.includes(playerId)) {
    throw new InvalidInputError(
      `${player.name} is not on the roster for ${
        participant.name
      }. Add the player to this participant in the tournament roster first.`,
    );
  }

  return { participant, tournament };
};

const requireProposableAward = async (
  awards: AwardWriter,
  tournamentId: string,
  teamId: string,
  playerId: string,
) => {
  const { tournament, participant } = await requireEligibleAward(
    awards,
    tournamentId,
    { teamId },
    playerId,
  );

  if (tournament.source === "startgg") {
    throw new InvalidInputError("Awards of start.gg tournaments cannot be proposed");
  }

  return participant.id;
};

export class PlayerAwardService {
  constructor(
    private readonly reads: AwardQueries,
    private readonly transaction: AwardTransaction,
  ) {}
  async findByPlayerId(id: string) {
    const awards = await this.reads.byPlayer(id);

    if (!awards) {
      throw new NotFoundError(`Player with id "${id}" not found`);
    }

    return awards;
  }
  async findByTournamentId(id: string) {
    const awards = await this.reads.byTournament(id);

    if (!awards) {
      throw new NotFoundError(`Tournament with id "${id}" not found`);
    }

    return awards;
  }
  async create(
    tournamentId: string,
    participantId: string,
    playerId: string,
    awardType: PlayerAwardType,
    sourceUrl: string | null,
  ) {
    return await this.transaction.run(async ({ awards }) => {
      await requireEligibleAward(awards, tournamentId, { participantId }, playerId);

      return await awards.create({
        awardType,
        participantId,
        playerId,
        sourceUrl: parseDataSourceUrl(sourceUrl),
        tournamentId,
      });
    });
  }
  async requireProposable(tournamentId: string, teamId: string, playerId: string) {
    await this.transaction.run(
      async ({ awards }) => await requireProposableAward(awards, tournamentId, teamId, playerId),
    );
  }
  /** An approved proposal replaces the stage's award of the same type, so it also corrects one. */
  async createForTeam(
    tournamentId: string,
    teamId: string,
    playerId: string,
    awardType: PlayerAwardType,
    sourceUrl: string,
  ) {
    return await this.transaction.run(async ({ awards }) => {
      const participantId = await requireProposableAward(awards, tournamentId, teamId, playerId);
      await awards.removeType(tournamentId, awardType);

      return await awards.create({
        awardType,
        participantId,
        playerId,
        sourceUrl: parseDataSourceUrl(sourceUrl),
        tournamentId,
      });
    });
  }
  /** An award source is staff metadata, so it applies to the award of any stage. */
  async setSource(awardId: string, sourceUrl: string | null) {
    return await this.transaction.run(async ({ awards }) => {
      const award = await awards.setSource(awardId, parseDataSourceUrl(sourceUrl));

      if (!award) {
        throw new NotFoundError(`Award with id "${awardId}" not found`);
      }

      return award;
    });
  }
  async delete(tournamentId: string, awardId: string) {
    await this.transaction.run(async ({ awards }) => {
      if (!(await awards.remove(tournamentId, awardId))) {
        throw new NotFoundError(
          `Award with id "${awardId}" was not found for tournament "${tournamentId}"`,
        );
      }
    });
  }
}
