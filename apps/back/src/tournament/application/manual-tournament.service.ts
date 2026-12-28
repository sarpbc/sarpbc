import { SITE_TIME_ZONE, endOfIsoDayIn, stageSlug } from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { Tournament } from "../domain/tournament";
import type { TournamentStaffField } from "../domain/tournament";
import {
  correctionSource,
  markStaffFields,
  recordCorrection,
} from "../../common/domain/staff-fields";
import { toEventRef } from "../domain/tournament-event";
import type { TournamentParticipant } from "../domain/tournament-participant";
import { assertLineupFitsFormat, playerGroupKey } from "../domain/tournament-format";
import type {
  CreateTournamentInput,
  ParticipantRosterInput,
  UpdateTournamentInput,
} from "./inputs";
import type { CompetitionAfterCommit } from "./after-commit";
import type {
  CompetitionTransaction,
  MatchWriter,
  TournamentQueries,
  TournamentWriter,
} from "./ports";
import { placeStage, requireEvent, requireLeague } from "./event-placement";
import { createOwnEvent, sharedEventSlugError, updateEvent } from "./manual-tournament-event";
import {
  assertParticipantRoster,
  assertUpdatedLineup,
  setRosters,
  syncParticipants,
  syncPlayerParticipants,
} from "./manual-tournament-lineup";
import { nonBlank } from "../../common/domain/text";
import { parseDataSourceUrl } from "../../common/domain/data-source";

const optionalDate = (value: string | null | undefined) =>
  value !== null && value !== undefined && value !== "" ? new Date(value) : null;

// WARNING: `new Date("YYYY-MM-DD")` is midnight UTC, which would end the stage before its last day is played.
const optionalEndDate = (value: string | null | undefined) =>
  value === null || value === undefined
    ? null
    : (endOfIsoDayIn(value, SITE_TIME_ZONE) ?? optionalDate(value));

const patchedDate = (value: string | null | undefined) =>
  value === undefined ? undefined : optionalDate(value);

const lineupKey = (teamIds: readonly string[], playerGroups: readonly (readonly string[])[]) =>
  [teamIds.toSorted().join(","), playerGroups.map(playerGroupKey).toSorted().join(";")].join("|");

const participantsChange = (
  current: readonly TournamentParticipant[],
  input: UpdateTournamentInput,
) => {
  const teamIds = current.flatMap((p) => (p.team ? [p.team.id] : []));
  const playerGroups = current.flatMap((p) => (p.team ? [] : [p.players.map(({ id }) => id)]));

  return [
    lineupKey(teamIds, playerGroups),
    input.teamIds === undefined && input.playerParticipants === undefined
      ? undefined
      : lineupKey(input.teamIds ?? teamIds, input.playerParticipants ?? playerGroups),
  ] as const;
};

const flag = (value: boolean | undefined) => (value === undefined ? undefined : String(value));

const correctSyncedStage = (
  tournament: Tournament,
  participants: readonly TournamentParticipant[],
  input: UpdateTournamentInput,
) => {
  recordCorrection<TournamentStaffField>(
    tournament,
    [
      ["name", tournament.name, input.name],
      [
        "tier",
        tournament.tier,
        input.tier === undefined ? undefined : (nonBlank(input.tier) ?? null),
      ],
      ["beginAt", tournament.beginAt, patchedDate(input.beginAt)],
      [
        "endAt",
        tournament.endAt,
        input.endAt === null || input.endAt === undefined
          ? undefined
          : optionalEndDate(input.endAt),
      ],
      ["league", tournament.league?.id ?? null, input.leagueId],
      ["event", tournament.event.id, input.eventId],
      ["format", tournament.format, input.format],
      ["participants", ...participantsChange(participants, input)],
      ["hasBracket", String(tournament.hasBracket), flag(input.hasBracket)],
    ],
    input.sourceUrl,
  );

  if (input.endAt === null) {
    tournament.staffFields = tournament.staffFields.filter((field) => field !== "endAt");
  }
};

const draftTournament = (input: CreateTournamentInput) => {
  const tournament = new Tournament();
  tournament.source = input.source ?? "manual";
  tournament.pandascoreId = null;
  tournament.name = input.name;
  tournament.format = input.format ?? "3v3";
  tournament.hasBracket = input.hasBracket ?? false;
  assertLineupFitsFormat(tournament.format, {
    playerGroups: input.playerParticipants ?? [],
    teamIds: input.teamIds ?? [],
  });
  tournament.tier = nonBlank(input.tier) ?? null;
  tournament.imageUrl = nonBlank(input.imageUrl) ?? null;
  tournament.beginAt = optionalDate(input.beginAt);
  tournament.endAt = optionalEndDate(input.endAt);
  tournament.assertDateOrder();

  return tournament;
};

const bracketToggle = async (matches: MatchWriter, tournamentId: string, hasBracket: boolean) => {
  if (hasBracket) {
    return true;
  }

  const stage = await matches.bracket(tournamentId);

  if (stage.matches.some((match) => match.previousMatches.length > 0)) {
    throw new InvalidInputError(
      "This stage still has bracket links. Remove them from its matches before disabling the bracket.",
    );
  }

  return false;
};

const requireTournament = async (writer: TournamentWriter, id: string) => {
  const tournament = await writer.load(id);

  if (!tournament) {
    throw new NotFoundError(`Tournament with id "${id}" was not found.`);
  }

  return tournament;
};

export class ManualTournamentService {
  constructor(
    private readonly reads: TournamentQueries,
    private readonly transaction: CompetitionTransaction,
    private readonly afterCommit: CompetitionAfterCommit,
  ) {}
  async create(input: CreateTournamentInput) {
    const id = await this.transaction.run(async ({ tournaments, events }) => {
      const tournament = draftTournament(input);
      tournament.league = await requireLeague(tournaments, input.leagueId);

      if (input.eventId !== undefined && input.eventId !== "") {
        if (input.slug !== undefined) {
          throw sharedEventSlugError();
        }

        await placeStage(events, tournament, await requireEvent(events, input.eventId));
      } else {
        tournament.slug = stageSlug(input.name);
        tournament.event = toEventRef(await createOwnEvent(events, tournament, input.slug));
      }

      await tournaments.save(tournament);

      if (input.teamIds?.length !== undefined && input.teamIds.length !== 0) {
        await syncParticipants(tournaments, tournament, input.teamIds);
      }

      if (input.playerParticipants?.length !== undefined && input.playerParticipants.length !== 0) {
        await syncPlayerParticipants(tournaments, tournament, input.playerParticipants);
      }

      return tournament.id;
    });

    return await this.detail(id);
  }
  async update(id: string, input: UpdateTournamentInput) {
    await this.transaction.run(async ({ tournaments, events, matches }) => {
      const tournament = await tournaments.load(id);

      if (!tournament) {
        throw new NotFoundError(`Tournament with id "${id}" was not found.`);
      }

      const previousName = tournament.name;
      const synced = tournament.source === "pandascore";

      if (synced) {
        correctSyncedStage(tournament, await tournaments.participants(tournament.id), input);
      }

      if (input.sourceUrl !== undefined) {
        tournament.sourceUrl = parseDataSourceUrl(input.sourceUrl);
      }

      if (input.name !== undefined) {
        tournament.name = input.name;
      }

      if (input.tier !== undefined) {
        tournament.tier = nonBlank(input.tier) ?? null;
      }

      if (input.beginAt !== undefined) {
        tournament.beginAt = input.beginAt === null ? null : new Date(input.beginAt);
      }

      if (input.endAt !== undefined) {
        tournament.endAt = optionalEndDate(input.endAt);
      }

      if (input.imageUrl !== undefined) {
        tournament.imageUrl = nonBlank(input.imageUrl) ?? null;
      }

      tournament.assertDateOrder();

      if (input.leagueId !== undefined) {
        tournament.league = await requireLeague(tournaments, input.leagueId);
      }

      await updateEvent(events, tournament, previousName, input);
      await assertUpdatedLineup(tournaments, tournament, input);

      if (input.teamIds !== undefined) {
        await syncParticipants(tournaments, tournament, input.teamIds);
      }

      if (input.playerParticipants !== undefined) {
        await syncPlayerParticipants(tournaments, tournament, input.playerParticipants);
      }

      if (input.rosters !== undefined) {
        await setRosters(
          tournaments,
          tournament,
          synced
            ? input.rosters.map((roster) => ({
                ...roster,
                sourceUrl: correctionSource(tournament.sourceUrl, roster.sourceUrl ?? undefined),
              }))
            : input.rosters,
        );
      }

      if (input.hasBracket !== undefined) {
        tournament.hasBracket = await bracketToggle(matches, tournament.id, input.hasBracket);
      }

      await tournaments.save(tournament);
    });
    await this.afterCommit.settle({ tournamentIds: [id] });

    return await this.detail(id);
  }
  async requireRoster(id: string, roster: Omit<ParticipantRosterInput, "sourceUrl">) {
    await this.transaction.run(async ({ tournaments }) => {
      await requireTournament(tournaments, id);
      await assertParticipantRoster(tournaments, id, roster);
    });
  }
  /** Any stage, PandaScore included: a roster with a source is a staff correction the sync keeps. */
  async setRoster(id: string, roster: ParticipantRosterInput & { sourceUrl: string }) {
    await this.transaction.run(async ({ tournaments }) => {
      const tournament = await requireTournament(tournaments, id);
      await assertParticipantRoster(tournaments, id, roster);
      await setRosters(tournaments, tournament, [roster]);
    });
    await this.afterCommit.settle({ tournamentIds: [id] });

    return await this.detail(id);
  }
  /**
   * The stage winner is the participant trophies are read from.
   * On a PandaScore stage a change needs a source and the sync keeps it; clearing hands it back.
   * On a manual stage the winner is marked so a later PandaScore link does not replace it.
   */
  async setWinner(id: string, participantId: string | null, sourceUrl?: string | null) {
    await this.transaction.run(async ({ tournaments }) => {
      const tournament = await requireTournament(tournaments, id);
      const participants = await tournaments.participants(tournament.id);

      const winner =
        participantId === null
          ? null
          : (participants.find((participant) => participant.id === participantId) ?? null);

      if (participantId !== null && winner === null) {
        throw new InvalidInputError(
          `Participant "${participantId}" is not in "${tournament.name}".`,
        );
      }

      const synced = tournament.source === "pandascore";

      if (synced && participantId !== null) {
        recordCorrection<TournamentStaffField>(
          tournament,
          [["winner", tournament.winner?.id ?? null, participantId]],
          sourceUrl,
        );
      }

      if (!synced && participantId !== null && (tournament.winner?.id ?? null) !== participantId) {
        markStaffFields(tournament, ["winner"]);
      }

      if (participantId === null) {
        tournament.staffFields = tournament.staffFields.filter((field) => field !== "winner");
      }

      if (sourceUrl !== undefined) {
        tournament.sourceUrl = parseDataSourceUrl(sourceUrl);
      }

      tournament.winner = winner;
      await tournaments.save(tournament);
    });
    await this.afterCommit.settle({ tournamentIds: [id] });

    return await this.detail(id);
  }
  /** A stage source is staff metadata, so it applies to PandaScore and start.gg stages too. */
  async setSource(id: string, sourceUrl: string | null) {
    await this.transaction.run(async ({ tournaments }) => {
      const tournament = await requireTournament(tournaments, id);
      tournament.sourceUrl = parseDataSourceUrl(sourceUrl);
      await tournaments.save(tournament);
    });
    await this.afterCommit.settle({ tournamentIds: [id] });

    return await this.detail(id);
  }
  async setPickemsEnabled(id: string, enabled: boolean) {
    await this.transaction.run(async ({ tournaments }) => {
      const tournament = await tournaments.load(id);

      if (!tournament) {
        throw new NotFoundError("Tournament not found");
      }

      tournament.pickemsEnabled = enabled;
      await tournaments.save(tournament);
    });
    await this.afterCommit.settle({ tournamentIds: [id] });
  }
  private async detail(id: string) {
    const tournament = await this.reads.findById(id);

    if (!tournament) {
      throw new NotFoundError(`Tournament with id "${id}" was not found after save.`);
    }

    return tournament;
  }
}
