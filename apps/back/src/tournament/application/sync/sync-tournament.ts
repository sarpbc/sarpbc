import { v4 } from "uuid";
import { mapSequentially } from "../../../common/application/sequentially";
import { isStaffField } from "../../../common/domain/staff-fields";
import { allocateSlug, eventSlug } from "@sarpbc/utils";
import { Team } from "../../../roster/domain/team";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { League } from "../../domain/league";
import { counterpartSearchWindow, findManualCounterpart } from "../../domain/manual-counterpart";
import { Tournament } from "../../domain/tournament";
import { inferEndAt } from "../../domain/tournament-end";
import { TournamentEvent, eventDisplayName, toEventRef } from "../../domain/tournament-event";
import { assertPandascoreUpsertAllowed, claimForPandascore } from "../../domain/tournament-source";
import { placeStage } from "../event-placement";
import type { UpsertTournamentCommand } from "../feed";
import type { CompetitionDiagnostics, CompetitionWriteScope, EventWriter } from "../ports";
import { applyLeague } from "./sync-catalog";

const manualCounterpart = async (
  scope: CompetitionWriteScope,
  diagnostics: CompetitionDiagnostics,
  command: UpsertTournamentCommand,
  league: League | null,
) => {
  const eventName = eventDisplayName({
    leagueName: league?.name ?? null,
    serieName: command.serie?.fullName ?? null,
    stageName: command.name,
  });

  const stage = {
    beginAt: command.beginAt ?? null,
    endAt: command.endAt ?? null,
    eventName,
    leagueId: league?.id ?? null,
    stageName: command.name,
  };

  const window = counterpartSearchWindow(stage);

  if (!window) {
    return null;
  }

  const candidates = await scope.tournaments.manualCandidates(window);
  const match = findManualCounterpart(stage, candidates);

  switch (match.kind) {
    case "none": {
      return null;
    }

    case "unique": {
      return match.id;
    }

    case "ambiguous": {
      diagnostics.warn("Several manual tournaments match a PandaScore stage; none linked", {
        pandascoreId: command.pandascoreId,
        tournamentIds: match.ids,
      });

      return null;
    }

    default: {
      const neverMatch: never = match;

      return neverMatch;
    }
  }
};

const syncTarget = async (
  scope: CompetitionWriteScope,
  diagnostics: CompetitionDiagnostics,
  command: UpsertTournamentCommand,
  league: League | null,
  linkTournamentId: string | undefined,
) => {
  const synced = await scope.tournaments.byPandascoreId(command.pandascoreId);

  if (synced) {
    if (
      linkTournamentId !== undefined &&
      linkTournamentId !== "" &&
      synced.id !== linkTournamentId
    ) {
      throw new ConflictError(
        `PandaScore tournament ${command.pandascoreId} is already imported as tournament ${synced.id}.`,
      );
    }

    return synced;
  }

  const manualId =
    linkTournamentId ?? (await manualCounterpart(scope, diagnostics, command, league));

  if (manualId === null || manualId === "") {
    return null;
  }

  const manual = await scope.tournaments.load(manualId);

  if (!manual) {
    throw new NotFoundError(`Tournament with id "${manualId}" was not found.`);
  }

  claimForPandascore(manual, command.pandascoreId, command.endAt ?? null);

  return manual;
};

export const settleEndAt = async (scope: CompetitionWriteScope, tournament: Tournament) => {
  if (tournament.endAt || isStaffField(tournament, "endAt")) {
    return;
  }

  const timings = await scope.matches.timings(tournament.id);
  const endAt = inferEndAt(timings);

  if (!endAt) {
    return;
  }

  tournament.endAt = endAt;
  await scope.tournaments.save(tournament);
};

const findExistingEvent = async (
  events: EventWriter,
  command: UpsertTournamentCommand,
  currentEventId: string | null,
  league: League | null,
  name: string,
) => {
  const { serie } = command;

  const current =
    currentEventId !== null && currentEventId !== "" ? await events.load(currentEventId) : null;

  const unclaimedCurrent = current?.pandascoreSerieId === null ? current : null;

  if (!serie) {
    return unclaimedCurrent;
  }

  return (
    (await events.bySerieId(serie.pandascoreId)) ??
    unclaimedCurrent ??
    (await events.unclaimedByName(league?.id ?? null, name))
  );
};

// WARNING: backfilled events must claim their serie on first sync or they duplicate under a `-2` slug.
const resolveEvent = async (
  events: EventWriter,
  currentEventId: string | null,
  command: UpsertTournamentCommand,
  league: League | null,
) => {
  const { serie } = command;

  const name = eventDisplayName({
    leagueName: league?.name ?? null,
    serieName: serie?.fullName ?? null,
    stageName: command.name,
  });

  const found = await findExistingEvent(events, command, currentEventId, league, name);
  const event = found ?? new TournamentEvent();

  if (!found) {
    const year = serie?.year ?? command.beginAt?.getUTCFullYear() ?? null;
    event.slug = await allocateSlug(
      eventSlug(name, year),
      async (slug) => await events.slugTaken(slug, null),
    );
  }

  const kept = { league: isStaffField(event, "league"), name: isStaffField(event, "name") };
  const renamed = found !== null && !kept.name && found.name !== name;
  event.pandascoreSerieId = serie?.pandascoreId ?? event.pandascoreSerieId;

  if (!kept.name) {
    event.name = name;
  }

  if (!kept.league) {
    event.league = league;
  }

  await events.save(event);

  return { event, renamed };
};

const copyTournamentFields = (
  tournament: Tournament,
  command: UpsertTournamentCommand,
  league: League | null,
) => {
  tournament.source = "pandascore";

  if (!isStaffField(tournament, "name")) {
    tournament.name = command.name;
  }

  if (!isStaffField(tournament, "tier")) {
    tournament.tier = command.tier ?? null;
  }

  if (!isStaffField(tournament, "beginAt")) {
    tournament.beginAt = command.beginAt ?? null;
  }

  if (!isStaffField(tournament, "endAt")) {
    tournament.endAt = command.endAt ?? null;
  }

  tournament.prizepool = command.prizepool ?? null;
  tournament.type = command.type ?? null;
  tournament.country = command.country ?? null;

  if (!isStaffField(tournament, "hasBracket")) {
    tournament.hasBracket = command.hasBracket ?? false;
  }

  tournament.winnerType = command.winnerType ?? null;

  if (!isStaffField(tournament, "league")) {
    tournament.league = league;
  }
};

const dropEmptyPreviousEvent = async (
  events: EventWriter,
  previousEventId: string,
  event: TournamentEvent,
) => {
  const remaining = await events.stages(previousEventId);

  if (remaining.length) {
    return;
  }

  const previous = await events.load(previousEventId);

  if (previous && event.streams.length === 0 && previous.streams.length > 0) {
    event.streams = previous.streams;
    await events.save(event);
  }

  await events.remove(previousEventId);
};

const syncEvent = async (
  scope: CompetitionWriteScope,
  tournament: Tournament,
  previousEventId: string | null,
  command: UpsertTournamentCommand,
  league: League | null,
) => {
  const { event, renamed } = await resolveEvent(scope.events, previousEventId, command, league);

  if (event.id === previousEventId) {
    tournament.event = toEventRef(event);
  } else {
    await placeStage(scope.events, tournament, event);
    await scope.tournaments.save(tournament);
  }

  if (previousEventId !== null && previousEventId !== "" && previousEventId !== event.id) {
    await dropEmptyPreviousEvent(scope.events, previousEventId, event);
  }

  return renamed ? await scope.events.stages(event.id) : [];
};

const importExpectedRoster = async (
  scope: CompetitionWriteScope,
  tournament: Tournament,
  command: UpsertTournamentCommand,
) => {
  const participants = await scope.tournaments.participants(tournament.id);
  const keepsParticipants = isStaffField(tournament, "participants");

  const pandascoreTeams = new Map(
    participants.flatMap((participant) =>
      participant.team?.pandascoreId !== null &&
      participant.team?.pandascoreId !== undefined &&
      participant.team.pandascoreId !== 0
        ? [[participant.id, participant.team.pandascoreId]]
        : [],
    ),
  );

  // WARNING: rosters are written in provider order; team and player upserts share unique slugs and ids.
  await mapSequentially(command.expectedRoster ?? [], async (roster) => {
    const team = await scope.rosters.upsertTeam(roster.team);
    const existingParticipant = participants.find((p) => p.team?.id === team.id);

    const imported = await mapSequentially(
      roster.players,
      async (player) => await scope.rosters.upsertPlayer(player),
    );

    if (existingParticipant === undefined && keepsParticipants) {
      return;
    }

    const playerIds =
      existingParticipant !== undefined && existingParticipant.rosterSourceUrl !== null
        ? existingParticipant.players.map((player) => player.id)
        : imported.map((player) => player.id);

    const participantId = existingParticipant?.id ?? v4();

    if (roster.team.pandascoreId !== undefined && roster.team.pandascoreId !== 0) {
      pandascoreTeams.set(participantId, roster.team.pandascoreId);
    }

    await scope.tournaments.saveParticipant({
      id: participantId,
      playerIds,
      rosterSourceUrl: existingParticipant?.rosterSourceUrl ?? null,
      teamId: team.id,
      tournamentId: tournament.id,
    });

    if (roster.team.pandascoreId === command.winnerPandascoreTeamId) {
      tournament.winner = {
        createdAt: existingParticipant?.createdAt ?? new Date(),
        id: participantId,
        players: [],
        rosterSourceUrl: existingParticipant?.rosterSourceUrl ?? null,
        team:
          existingParticipant?.team ?? Object.assign(new Team(), { ...roster.team, id: team.id }),
        tournamentId: tournament.id,
        updatedAt: new Date(),
      };
    }
  });

  if (command.standings) {
    const ranks = new Map(command.standings.map((s) => [s.teamPandascoreId, s.rank]));
    await scope.tournaments.setPlacements(
      new Map([...pandascoreTeams].map(([id, teamId]) => [id, ranks.get(teamId) ?? null])),
    );
  }
};

export const applyTournament = async (
  scope: CompetitionWriteScope,
  diagnostics: CompetitionDiagnostics,
  command: UpsertTournamentCommand,
  linkTournamentId?: string,
) => {
  const league = command.league ? await applyLeague(scope, command.league) : null;
  const existing = await syncTarget(scope, diagnostics, command, league, linkTournamentId);

  if (existing) {
    assertPandascoreUpsertAllowed(existing, command.pandascoreId);
  }

  const tournament =
    existing ?? Object.assign(new Tournament(), { pandascoreId: command.pandascoreId });

  copyTournamentFields(tournament, command, league);

  const siblings = isStaffField(tournament, "event")
    ? []
    : await syncEvent(scope, tournament, existing?.event.id ?? null, command, league);

  await scope.tournaments.save(tournament);
  await importExpectedRoster(scope, tournament, command);
  await scope.tournaments.save(tournament);

  return {
    stageIds: [...new Set([tournament.id, ...siblings.map((stage) => stage.id)])],
    tournament,
  };
};
