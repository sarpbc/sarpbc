import { v4 } from "uuid";
import { mapSequentially } from "../../../common/application/sequentially";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { Match } from "../../domain/match";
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
import type { BracketLinkInput, BracketSlot, MatchSides } from "@sarpbc/types";
import { parseDataSourceUrl } from "../../../common/domain/data-source";
import { isStaffField, recordCorrection } from "../../../common/domain/staff-fields";
import type { MatchStaffField } from "../../domain/match";
import { claimMatchForPandascore } from "../../domain/tournament-source";

const requireParticipants = async (
  writer: MatchWriter,
  tournamentId: string,
  participantIds: string[],
) => {
  const available = await writer.participants(tournamentId);
  const ids = new Set(participantIds);
  const participants = available.filter((p) => ids.has(p.id));

  if (participants.length !== participantIds.length) {
    throw new InvalidInputError("Some participants not found in this tournament");
  }

  return participants;
};

const toBracketLinks = (matchId: string, links: readonly BracketLinkSpec[]) =>
  links.map((link) => ({
    id: v4(),
    match: { id: matchId },
    previousMatch: { id: link.previousMatchId },
    slot: link.slot,
    type: link.type,
  }));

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
    match.results = [];

    for (const r of input.results) {
      const participant = participants.find((p) => p.id === r.participantId);

      if (participant) {
        match.results.push({
          id: v4(),
          match: { id: match.id },
          participant: { id: participant.id },
          score: r.score,
        });
      }
    }
  }

  if (match.hasEnded() && input.results) {
    const winnerId = winnerFromResults(
      input.results.filter((r): r is { participantId: string; score: number } =>
        Boolean(r.participantId),
      ),
    );

    if (winnerId !== null && winnerId !== "") {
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
  const tournament = await writer.tournament(tournamentId);

  if (!tournament) {
    throw new NotFoundError("Tournament not found");
  }

  const sides = toMatchSides(input.participantIds);
  const ids = presentIds(sides);
  const available = await requireParticipants(writer, tournamentId, ids);
  const participants = ids.flatMap((id) => available.find((p) => p.id === id) ?? []);

  const match = new Match();
  match.tournament = tournament;
  match.source = tournament.source === "startgg" ? "startgg" : "manual";
  match.sourceUrl = parseDataSourceUrl(input.sourceUrl ?? null);
  match.firstSideEmpty = isFirstSideEmpty(sides);

  if (input.previousMatches?.length !== undefined && input.previousMatches.length !== 0) {
    await linkSides(writer, match, sides, input.previousMatches);
  }

  applyMatchFields(match, participants, {
    ...input,
    participantIds: ids,
    status: input.status ?? (participants.length < 2 ? "not_started" : undefined),
  });
  match.assertUndecidedWithoutBothSides();
  await persist(writer, match);

  return match;
};

export const createEmptyBracketInTransaction = async (
  writer: MatchWriter,
  tournamentId: string,
  input: EmptyBracketInput,
) => {
  const tournament = await writer.tournament(tournamentId);

  if (!tournament) {
    throw new NotFoundError("Tournament not found");
  }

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

  const planned = emptySingleEliminationBracket(input.teams).map((slot) => {
    const match = new Match();
    match.tournament = tournament;
    match.source = tournament.source === "startgg" ? "startgg" : "manual";

    return { match, slot };
  });

  await mapSequentially(planned, async ({ slot, match }) => {
    match.previousMatches = toBracketLinks(
      match.id,
      slot.previousMatches.flatMap(({ index, type, slot: side }) => {
        const previous: (typeof planned)[number] | undefined = planned[index];

        return previous === undefined
          ? []
          : [{ previousMatchId: previous.match.id, slot: side, type }];
      }),
    );
    applyMatchFields(match, [], {
      name: slot.name,
      numberOfGames: input.numberOfGames,
      participantIds: [],
      status: "not_started",
    });
    await persist(writer, match);
  });

  return planned.map(({ match }) => match);
};

const staffKeptFields = (match: Match, input: SyncedMatchInput) =>
  ({
    beginAt: isStaffField(match, "beginAt") ? (match.beginAt ?? undefined) : input.beginAt,
    endAt: isStaffField(match, "endAt") ? (match.endAt ?? undefined) : input.endAt,
    name: isStaffField(match, "name") ? match.name : input.name,
    numberOfGames: isStaffField(match, "numberOfGames")
      ? (match.numberOfGames ?? undefined)
      : input.numberOfGames,
    participantIds: isStaffField(match, "participants")
      ? match.participants.map((participant) => participant.id)
      : input.participantIds,
    results: isStaffField(match, "results")
      ? match.results.map((result) => ({
          participantId: result.participant.id,
          score: result.score,
        }))
      : input.results,
    status: isStaffField(match, "status") ? (match.status ?? undefined) : input.status,
  }) satisfies MatchFields;

const playedBy = (input: SyncedMatchInput, participant: TournamentParticipant) =>
  (input.results ?? []).some((r) => r.participantId === participant.id && r.score > 0);

const syncedMatch = async (writer: MatchWriter, input: SyncedMatchInput) => {
  const synced = await writer.byPandascoreId(input.pandascoreId);

  if (synced || input.claimMatchId === undefined) {
    return synced;
  }

  const claimed = await writer.load(input.claimMatchId);

  if (!claimed) {
    throw new NotFoundError("Match not found");
  }

  claimMatchForPandascore(claimed, input.pandascoreId);

  return claimed;
};

export const upsertSyncedMatchInTransaction = async (
  writer: MatchWriter,
  tournamentId: string,
  input: SyncedMatchInput,
) => {
  const tournament = await writer.tournament(tournamentId);

  if (!tournament) {
    throw new NotFoundError("Tournament not found");
  }

  const participants = await requireParticipants(writer, tournamentId, input.participantIds);
  let match = await syncedMatch(writer, input);

  if (!match) {
    match = new Match();
    match.tournament = tournament;
    match.pandascoreId = input.pandascoreId;
    match.source = "pandascore";
  }

  if (input.officialStreams !== undefined) {
    match.officialStreams = input.officialStreams;
  }

  if (
    input.previousMatches?.length !== undefined &&
    input.previousMatches.length !== 0 &&
    !isStaffField(match, "bracket")
  ) {
    const previousMatches = await mapSequentially(input.previousMatches, async (link) => ({
      link,
      previous: await writer.byPandascoreId(link.matchPandascoreId),
    }));

    match.previousMatches = previousMatches.flatMap(({ link, previous }, index) => {
      const slot: BracketSlot | undefined = BRACKET_SLOTS[index];

      return previous && slot !== undefined
        ? [
            {
              id: v4(),
              match: { id: match.id },
              previousMatch: { id: previous.id },
              slot,
              type: link.type,
            },
          ]
        : [];
    });
  }

  const priorForfeiter = match.forfeitedBy;

  if (!isStaffField(match, "participants")) {
    match.firstSideEmpty = false;
  }

  applyMatchFields(
    match,
    isStaffField(match, "participants") ? match.participants : participants,
    staffKeptFields(match, input),
  );
  match.clearForfeit();

  const forfeitWinner = match.participants.find((p) => p.id === input.forfeitWinnerId);
  const reportedForfeiter = match.participants.find((p) => p.id !== input.forfeitWinnerId);
  const keptForfeiter = match.participants.find((p) => p.id === priorForfeiter?.id);

  if (isStaffField(match, "results")) {
    if (keptForfeiter && match.participants.length === 2) {
      match.declareForfeit(keptForfeiter);
    }
  } else if (forfeitWinner && reportedForfeiter && match.participants.length === 2) {
    match.declareForfeit(reportedForfeiter);
  } else if (keptForfeiter && match.participants.length === 2 && !playedBy(input, keptForfeiter)) {
    // WARNING: the provider often reports a walkover as 0-0 or canceled; a staff forfeit outlives that until it shows the forfeiter playing.
    match.declareForfeit(keptForfeiter);
  }

  await persist(writer, match);

  return match;
};

export const setForfeitInTransaction = async (
  writer: MatchWriter,
  id: string,
  forfeitedById: string | null,
  sourceUrl?: string | null,
) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  if (sourceUrl !== undefined) {
    match.sourceUrl = parseDataSourceUrl(sourceUrl);
  }

  if (forfeitedById === null) {
    match.clearForfeit();
  } else {
    const forfeiter = match.participants.find((p) => p.id === forfeitedById);

    if (!forfeiter) {
      throw new InvalidInputError("The forfeiting side must be a participant in this match");
    }

    match.declareForfeit(forfeiter);
  }

  await persist(writer, match);

  return match;
};

export const setWinnerInTransaction = async (writer: MatchWriter, id: string, winnerId: string) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  const winner = match.participants.find((p) => p.id === winnerId);

  if (!winner) {
    throw new InvalidInputError("Winner must be a participant in this match");
  }

  match.winner = winner;
  match.status = "finished";
  match.assertUndecidedWithoutBothSides();
  match.stampEnd(new Date());
  await persist(writer, match);

  return match;
};

const replaceParticipants = async (
  writer: MatchWriter,
  match: Match,
  participantIds: readonly string[],
  rescored: boolean,
) => {
  const participants = await requireParticipants(writer, match.tournament.id, [...participantIds]);
  const current = new Set(match.participants.map((p) => p.id));

  const changed =
    current.size !== participantIds.length || participantIds.some((id) => !current.has(id));

  if (changed && !rescored && (match.results.length > 0 || match.winner)) {
    throw new InvalidInputError(
      "This match already has scores or a winner. Send its new scores with the participants.",
    );
  }

  match.participants = participantIds.flatMap((id) => participants.find((p) => p.id === id) ?? []);

  if (match.winner && !participantIds.includes(match.winner.id)) {
    match.winner = null;
  }
};

const applyScheduleFields = (
  match: Match,
  { name, numberOfGames, beginAt, endAt, status }: UpdateMatchInput,
) => {
  match.name = name ?? match.name;
  match.numberOfGames = numberOfGames === undefined ? match.numberOfGames : numberOfGames;
  match.beginAt = beginAt === undefined ? match.beginAt : beginAt;
  match.endAt = endAt === undefined ? match.endAt : endAt;
  match.status = status ?? match.status;
};

const scoresKey = (results: readonly { participantId: string; score: number }[]) =>
  results
    .map(({ participantId, score }) => `${participantId}:${score}`)
    .toSorted()
    .join(",");

const gamesKey = (games: number | null) => (games === null ? null : String(games));

const sidesKey = (sides: MatchSides) => sides.map((id) => id ?? "").join(",");

const linksKey = (links: readonly BracketLinkSpec[]) =>
  links
    .map(({ slot, type, previousMatchId }) => `${slot}:${type}:${previousMatchId}`)
    .toSorted()
    .join(",");

const correctSyncedMatch = (match: Match, input: UpdateMatchInput) => {
  const sides =
    input.participantIds === undefined ? match.sideIds() : toMatchSides(input.participantIds);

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
        scoresKey(match.results.map((r) => ({ participantId: r.participant.id, score: r.score }))),
        input.results === undefined ? undefined : scoresKey(input.results),
      ],
    ],
    input.sourceUrl,
  );
};

const prepareMatchUpdate = (match: Match, input: UpdateMatchInput) => {
  if (match.pandascoreId !== null) {
    correctSyncedMatch(match, input);
  }

  if (input.sourceUrl !== undefined) {
    match.sourceUrl = parseDataSourceUrl(input.sourceUrl);
  }
};

const rewriteSides = async (writer: MatchWriter, match: Match, input: UpdateMatchInput) => {
  const sides =
    input.participantIds === undefined ? match.sideIds() : toMatchSides(input.participantIds);

  if (input.participantIds !== undefined) {
    await replaceParticipants(writer, match, presentIds(sides), input.results !== undefined);
    match.firstSideEmpty = isFirstSideEmpty(sides);
  }

  if (input.previousMatches !== undefined) {
    await linkSides(writer, match, sides, input.previousMatches);
  }
};

export const updateMatchInTransaction = async (
  writer: MatchWriter,
  id: string,
  input: UpdateMatchInput,
) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  prepareMatchUpdate(match, input);

  await rewriteSides(writer, match, input);

  applyScheduleFields(match, input);

  if (input.status !== undefined && input.status !== "finished" && input.endAt === undefined) {
    match.endAt = null;
  }

  if (input.results) {
    const ids = new Set(match.participants.map((p) => p.id));

    if (input.results.some((r) => !ids.has(r.participantId))) {
      throw new InvalidInputError("Scores must belong to participants in this match");
    }

    match.results = input.results.map((r) => ({
      id: v4(),
      match: { id: match.id },
      participant: { id: r.participantId },
      score: r.score,
    }));
  }

  const finished =
    input.status !== undefined && input.status !== ""
      ? input.status === "finished"
      : match.hasEnded();

  if (finished) {
    const winnerId = winnerFromResults(
      match.results.map((r) => ({ participantId: r.participant.id, score: r.score })),
    );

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
  await persist(writer, match);

  return match;
};

export const setVodsInTransaction = async (
  writer: MatchWriter,
  id: string,
  vods: readonly MatchVodInput[],
) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  match.vods = normalizeMatchVods(vods, match.numberOfGames);
  await persist(writer, match);

  return match;
};

export const setSourceInTransaction = async (
  writer: MatchWriter,
  id: string,
  sourceUrl: string | null,
) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  match.sourceUrl = parseDataSourceUrl(sourceUrl);
  await persist(writer, match);

  return match;
};

export const setGameVodsInTransaction = async (
  writer: MatchWriter,
  id: string,
  game: number,
  links: readonly MatchVodLink[],
) => {
  const match = await writer.load(id);

  if (!match) {
    throw new NotFoundError("Match not found");
  }

  match.vods = replaceGameVods(match.vods, game, links, match.numberOfGames);
  await persist(writer, match);

  return match;
};
