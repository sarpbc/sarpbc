import { v4 } from "uuid";
import { mapSequentially } from "../../../common/application/sequentially";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { Match } from "../../domain/match";
import type { MatchStaffField, TournamentSummary } from "../../domain/match";
import type { TournamentParticipant } from "../../domain/tournament-participant";
import type { MatchWriter } from "../ports";
import type {
  EmptyBracketInput,
  ManualMatchInput,
  MatchFields,
  SyncedMatchInput,
  UpdateMatchInput,
} from "../inputs";
import { winnerFromResults } from "@sarpbc/utils";
import { normalizeMatchVods, replaceGameVods } from "../../domain/match-vod";
import type { MatchVodInput, MatchVodLink } from "../../domain/match-vod";
import {
  assertBracketLinks,
  assignBracketSlots,
  emptySingleEliminationBracket,
  toMatchSides,
} from "../../domain/bracket";
import type { BracketLinkSpec } from "../../domain/bracket";
import { BRACKET_SLOTS } from "@sarpbc/types";
import type { BracketLinkInput, MatchSides } from "@sarpbc/types";
import { parseDataSourceUrl } from "../../../common/domain/data-source";
import { isStaffField, recordCorrection } from "../../../common/domain/staff-fields";
import { claimMatchForPandascore } from "../../domain/tournament-source";

interface Score {
  participantId: string;
  score: number;
}

const requireTournament = async (writer: MatchWriter, id: string) => {
  const tournament = await writer.tournament(id);

  if (!tournament) {
    throw new NotFoundError("Tournament not found");
  }

  return tournament;
};

const requireMatch = async (writer: MatchWriter, id: string) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  return match;
};

const requireParticipants = async (
  writer: MatchWriter,
  tournamentId: string,
  participantIds: readonly string[],
) => {
  const ids = new Set(participantIds);
  const available = await writer.participants(tournamentId);
  const participants = available.filter((p) => ids.has(p.id));

  if (participants.length !== participantIds.length) {
    throw new InvalidInputError("Some participants not found in this tournament");
  }

  return participants;
};

const inSideOrder = (participants: TournamentParticipant[], ids: readonly string[]) =>
  ids.flatMap((id) => participants.find((p) => p.id === id) ?? []);

const newMatch = (tournament: TournamentSummary) => {
  const match = new Match();
  match.tournament = tournament;
  match.source = tournament.source === "startgg" ? "startgg" : "manual";

  return match;
};

const toBracketLinks = (matchId: string, links: readonly BracketLinkSpec[]) =>
  links.map((link) => ({
    id: v4(),
    match: { id: matchId },
    previousMatch: { id: link.previousMatchId },
    slot: link.slot,
    type: link.type,
  }));

const toResults = (matchId: string, results: readonly Score[]) =>
  results.map((r) => ({
    id: v4(),
    match: { id: matchId },
    participant: { id: r.participantId },
    score: r.score,
  }));

const scoresOf = (match: Match) =>
  match.results.map((r) => ({ participantId: r.participant.id, score: r.score }));

const presentIds = (sides: MatchSides) => sides.filter((id) => id !== null);

const isFirstSideEmpty = (sides: MatchSides) => sides[0] === null && sides[1] !== null;

const linkSides = async (
  writer: MatchWriter,
  match: Match,
  sides: MatchSides,
  links: readonly BracketLinkInput[],
) => {
  const slotted = assignBracketSlots(sides, links);
  assertBracketLinks(match.id, slotted, await writer.bracket(match.tournament.id));
  match.previousMatches = toBracketLinks(match.id, slotted);
};

const persist = async (writer: MatchWriter, match: Match) => {
  match.dropBrokenForfeit();
  await writer.save(match);

  return match;
};

const editMatch = async (writer: MatchWriter, id: string, edit: (match: Match) => void) => {
  const match = await requireMatch(writer, id);
  edit(match);

  return await persist(writer, match);
};

const applyMatchFields = (
  match: Match,
  participants: TournamentParticipant[],
  input: MatchFields,
) => {
  const previousEndAt = match.endAt;
  match.name = input.name;
  match.beginAt = input.beginAt ?? null;
  match.endAt = input.endAt ?? null;
  match.status = input.status ?? null;
  match.numberOfGames = input.numberOfGames ?? null;
  match.participants = participants;

  if (input.results) {
    const scores = input.results.filter((r): r is Score => r.participantId !== null);
    match.results = toResults(
      match.id,
      scores.filter((r) => participants.some((p) => p.id === r.participantId)),
    );
    const winnerId = winnerFromResults(scores.filter((r) => r.participantId !== ""));

    if (match.hasEnded() && winnerId !== null && winnerId !== "") {
      match.winner = participants.find((p) => p.id === winnerId) ?? null;

      if (match.winner) {
        match.status = "finished";
      }
    }
  }

  match.stampEnd(previousEndAt ?? new Date());
};

export const createMatchInTransaction = async (
  writer: MatchWriter,
  tournamentId: string,
  input: ManualMatchInput,
) => {
  const tournament = await requireTournament(writer, tournamentId);
  const sides = toMatchSides(input.participantIds);
  const ids = presentIds(sides);
  const participants = inSideOrder(await requireParticipants(writer, tournamentId, ids), ids);

  const match = newMatch(tournament);
  match.sourceUrl = parseDataSourceUrl(input.sourceUrl ?? null);
  match.firstSideEmpty = isFirstSideEmpty(sides);

  if ((input.previousMatches ?? []).length > 0) {
    await linkSides(writer, match, sides, input.previousMatches ?? []);
  }

  applyMatchFields(match, participants, {
    ...input,
    participantIds: ids,
    status: input.status ?? (participants.length < 2 ? "not_started" : undefined),
  });
  match.assertUndecidedWithoutBothSides();

  return await persist(writer, match);
};

export const createEmptyBracketInTransaction = async (
  writer: MatchWriter,
  tournamentId: string,
  input: EmptyBracketInput,
) => {
  const tournament = await requireTournament(writer, tournamentId);

  if (tournament.source === "pandascore") {
    throw new InvalidInputError(
      "PandaScore fills the matches of this stage; add or correct them one at a time.",
    );
  }

  const stage = await writer.bracket(tournamentId);

  if (!stage.hasBracket) {
    throw new InvalidInputError("Enable the bracket on this stage before generating it.");
  }

  if (stage.matches.length > 0) {
    throw new InvalidInputError(
      "This stage already has matches. Generate an empty bracket on a stage without matches.",
    );
  }

  const planned = emptySingleEliminationBracket(input.teams).map((slot) => ({
    match: newMatch(tournament),
    slot,
  }));

  return await mapSequentially(planned, async ({ match, slot }) => {
    match.previousMatches = toBracketLinks(
      match.id,
      slot.previousMatches.flatMap(({ index, type, slot: side }) => {
        const feeder = planned[index];

        return feeder === undefined ? [] : [{ previousMatchId: feeder.match.id, slot: side, type }];
      }),
    );
    applyMatchFields(match, [], {
      name: slot.name,
      numberOfGames: input.numberOfGames,
      participantIds: [],
      status: "not_started",
    });

    return await persist(writer, match);
  });
};

const staffKeptFields = (match: Match, input: SyncedMatchInput) => {
  const kept = (field: MatchStaffField) => isStaffField(match, field);

  return {
    beginAt: kept("beginAt") ? (match.beginAt ?? undefined) : input.beginAt,
    endAt: kept("endAt") ? (match.endAt ?? undefined) : input.endAt,
    name: kept("name") ? match.name : input.name,
    numberOfGames: kept("numberOfGames") ? (match.numberOfGames ?? undefined) : input.numberOfGames,
    participantIds: kept("participants")
      ? match.participants.map((p) => p.id)
      : input.participantIds,
    results: kept("results") ? scoresOf(match) : input.results,
    status: kept("status") ? (match.status ?? undefined) : input.status,
  } satisfies MatchFields;
};

const syncedMatch = async (
  writer: MatchWriter,
  tournament: TournamentSummary,
  input: SyncedMatchInput,
) => {
  const synced = await writer.byPandascoreId(input.pandascoreId);

  if (synced) {
    return synced;
  }

  if (input.claimMatchId !== undefined) {
    const claimed = await requireMatch(writer, input.claimMatchId);
    claimMatchForPandascore(claimed, input.pandascoreId);

    return claimed;
  }

  const match = new Match();
  match.tournament = tournament;
  match.pandascoreId = input.pandascoreId;
  match.source = "pandascore";

  return match;
};

export const upsertSyncedMatchInTransaction = async (
  writer: MatchWriter,
  tournamentId: string,
  input: SyncedMatchInput,
) => {
  const tournament = await requireTournament(writer, tournamentId);
  const participants = await requireParticipants(writer, tournamentId, input.participantIds);
  const match = await syncedMatch(writer, tournament, input);
  const keepsSides = isStaffField(match, "participants");

  if (input.officialStreams !== undefined) {
    match.officialStreams = input.officialStreams;
  }

  if ((input.previousMatches ?? []).length > 0 && !isStaffField(match, "bracket")) {
    const previous = await mapSequentially(
      input.previousMatches ?? [],
      async (link) => await writer.byPandascoreId(link.matchPandascoreId),
    );

    match.previousMatches = toBracketLinks(
      match.id,
      (input.previousMatches ?? []).flatMap(({ type }, index) => {
        const previousMatch = previous[index];
        const slot = BRACKET_SLOTS[index];

        return previousMatch && slot !== undefined
          ? [{ previousMatchId: previousMatch.id, slot, type }]
          : [];
      }),
    );
  }

  const priorForfeiter = match.forfeitedBy;

  if (!keepsSides) {
    match.firstSideEmpty = false;
  }

  applyMatchFields(
    match,
    keepsSides ? match.participants : participants,
    staffKeptFields(match, input),
  );
  match.clearForfeit();

  const twoSided = match.participants.length === 2;
  const reportedForfeiter = match.participants.find((p) => p.id !== input.forfeitWinnerId);
  const keptForfeiter = match.participants.find((p) => p.id === priorForfeiter?.id);
  const reported = match.participants.some((p) => p.id === input.forfeitWinnerId);

  const keptPlayed = (input.results ?? []).some(
    (r) => r.participantId === keptForfeiter?.id && r.score > 0,
  );

  if (isStaffField(match, "results")) {
    if (keptForfeiter && twoSided) {
      match.declareForfeit(keptForfeiter);
    }
  } else if (reported && reportedForfeiter && twoSided) {
    match.declareForfeit(reportedForfeiter);
  } else if (keptForfeiter && twoSided && !keptPlayed) {
    // WARNING: the provider often reports a walkover as 0-0 or canceled; a staff forfeit outlives that until it shows the forfeiter playing.
    match.declareForfeit(keptForfeiter);
  }

  return await persist(writer, match);
};

export const setForfeitInTransaction = async (
  writer: MatchWriter,
  id: string,
  forfeitedById: string | null,
  sourceUrl?: string | null,
) =>
  await editMatch(writer, id, (match) => {
    if (sourceUrl !== undefined) {
      match.sourceUrl = parseDataSourceUrl(sourceUrl);
    }

    if (forfeitedById === null) {
      match.clearForfeit();

      return;
    }

    const forfeiter = match.participants.find((p) => p.id === forfeitedById);

    if (!forfeiter) {
      throw new InvalidInputError("The forfeiting side must be a participant in this match");
    }

    match.declareForfeit(forfeiter);
  });

export const setWinnerInTransaction = async (writer: MatchWriter, id: string, winnerId: string) =>
  await editMatch(writer, id, (match) => {
    const winner = match.participants.find((p) => p.id === winnerId);

    if (!winner) {
      throw new InvalidInputError("Winner must be a participant in this match");
    }

    match.winner = winner;
    match.status = "finished";
    match.assertUndecidedWithoutBothSides();
    match.stampEnd(new Date());
  });

const replaceParticipants = async (
  writer: MatchWriter,
  match: Match,
  participantIds: readonly string[],
  rescored: boolean,
) => {
  const participants = await requireParticipants(writer, match.tournament.id, participantIds);
  const current = new Set(match.participants.map((p) => p.id));

  const changed =
    current.size !== participantIds.length || participantIds.some((id) => !current.has(id));

  if (changed && !rescored && (match.results.length > 0 || match.winner)) {
    throw new InvalidInputError(
      "This match already has scores or a winner. Send its new scores with the participants.",
    );
  }

  match.participants = inSideOrder(participants, participantIds);

  if (match.winner && !participantIds.includes(match.winner.id)) {
    match.winner = null;
  }
};

const sortedKey = (parts: readonly string[]) => parts.toSorted().join(",");

const scoresKey = (results: readonly Score[]) =>
  sortedKey(results.map(({ participantId, score }) => `${participantId}:${score}`));

const linksKey = (links: readonly BracketLinkSpec[]) =>
  sortedKey(links.map(({ slot, type, previousMatchId }) => `${slot}:${type}:${previousMatchId}`));

const gamesKey = (games: number | null) => (games === null ? null : String(games));

const sidesKey = (sides: MatchSides) => sides.map((id) => id ?? "").join(",");

const correctSyncedMatch = (match: Match, input: UpdateMatchInput, sides: MatchSides) => {
  const resetsEnd = input.status !== undefined && input.status !== "finished";

  recordCorrection<MatchStaffField>(
    match,
    [
      ["name", match.name, input.name],
      [
        "numberOfGames",
        gamesKey(match.numberOfGames),
        input.numberOfGames === undefined ? undefined : gamesKey(input.numberOfGames),
      ],
      ["beginAt", match.beginAt, input.beginAt],
      ["endAt", match.endAt, input.endAt === undefined && resetsEnd ? null : input.endAt],
      ["status", match.status, input.status],
      [
        "participants",
        sidesKey(match.sideIds()),
        input.participantIds === undefined ? undefined : sidesKey(sides),
      ],
      [
        "bracket",
        linksKey(
          match.previousMatches.map(({ previousMatch, slot, type }) => ({
            previousMatchId: previousMatch.id,
            slot,
            type,
          })),
        ),
        input.previousMatches === undefined
          ? undefined
          : linksKey(assignBracketSlots(sides, input.previousMatches)),
      ],
      [
        "results",
        scoresKey(scoresOf(match)),
        input.results === undefined ? undefined : scoresKey(input.results),
      ],
    ],
    input.sourceUrl,
  );
};

const applyScheduleFields = (match: Match, input: UpdateMatchInput) => {
  match.name = input.name ?? match.name;
  match.numberOfGames =
    input.numberOfGames === undefined ? match.numberOfGames : input.numberOfGames;
  match.beginAt = input.beginAt === undefined ? match.beginAt : input.beginAt;

  if (input.endAt !== undefined) {
    match.endAt = input.endAt;
  } else if (input.status !== undefined && input.status !== "finished") {
    match.endAt = null;
  }

  match.status = input.status ?? match.status;
};

export const updateMatchInTransaction = async (
  writer: MatchWriter,
  id: string,
  input: UpdateMatchInput,
) => {
  const match = await requireMatch(writer, id);

  const sides =
    input.participantIds === undefined ? match.sideIds() : toMatchSides(input.participantIds);

  if (match.pandascoreId !== null) {
    correctSyncedMatch(match, input, sides);
  }

  if (input.sourceUrl !== undefined) {
    match.sourceUrl = parseDataSourceUrl(input.sourceUrl);
  }

  if (input.participantIds !== undefined) {
    await replaceParticipants(writer, match, presentIds(sides), input.results !== undefined);
    match.firstSideEmpty = isFirstSideEmpty(sides);
  }

  if (input.previousMatches !== undefined) {
    await linkSides(writer, match, sides, input.previousMatches);
  }

  applyScheduleFields(match, input);

  if (input.results) {
    const ids = new Set(match.participants.map((p) => p.id));

    if (input.results.some((r) => !ids.has(r.participantId))) {
      throw new InvalidInputError("Scores must belong to participants in this match");
    }

    match.results = toResults(match.id, input.results);
  }

  const finished =
    input.status !== undefined && input.status !== ""
      ? input.status === "finished"
      : match.hasEnded();

  if (finished) {
    const winnerId = winnerFromResults(scoresOf(match));
    const winner = match.participants.find((p) => p.id === winnerId) ?? null;

    if (winner || input.results) {
      match.winner = winner;
    }

    if (match.winner) {
      match.status = "finished";
    }
  } else {
    match.winner = null;
  }

  const playing =
    input.status !== undefined || input.results !== undefined || input.participantIds !== undefined;

  if (match.pandascoreId === null || playing) {
    match.assertUndecidedWithoutBothSides();
  }

  match.stampEnd(new Date());

  return await persist(writer, match);
};

export const setVodsInTransaction = async (
  writer: MatchWriter,
  id: string,
  vods: readonly MatchVodInput[],
) =>
  await editMatch(writer, id, (match) => {
    match.vods = normalizeMatchVods(vods, match.numberOfGames);
  });

export const setSourceInTransaction = async (
  writer: MatchWriter,
  id: string,
  sourceUrl: string | null,
) =>
  await editMatch(writer, id, (match) => {
    match.sourceUrl = parseDataSourceUrl(sourceUrl);
  });

export const setGameVodsInTransaction = async (
  writer: MatchWriter,
  id: string,
  game: number,
  links: readonly MatchVodLink[],
) =>
  await editMatch(writer, id, (match) => {
    match.vods = replaceGameVods(match.vods, game, links, match.numberOfGames);
  });
