import { v4 } from "uuid";
import { mapSequentially } from "../../../common/application/sequentially";
import { isStaffField, markStaffFields } from "../../../common/domain/staff-fields";
import { allocateSlug, eventSlug } from "@sarpbc/utils";
import { Team } from "../../../roster/domain/team";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { League } from "../../domain/league";
import { counterpartSearchWindow, findManualCounterpart } from "../../domain/manual-counterpart";
import type { CounterpartMatch, ProviderStage } from "../../domain/manual-counterpart";
import { Tournament } from "../../domain/tournament";
import { inferEndAt } from "../../domain/tournament-end";
import {
  TournamentEvent,
  eventDisplayName,
  ownsEvent,
  toEventRef,
} from "../../domain/tournament-event";
import { assertPandascoreUpsertAllowed, claimForPandascore } from "../../domain/tournament-source";
import { placeStage } from "../event-placement";
import type { UpsertTournamentCommand } from "../feed";
import type { CompetitionDiagnostics, CompetitionWriteScope, EventWriter } from "../ports";
import type { MergedDuplicate, ProposedLink } from "./sync-applied";
import { applyLeague } from "./sync-catalog";
import { mergeDuplicateStage } from "./sync-merge";

const providerStage = async (scope: CompetitionWriteScope, command: UpsertTournamentCommand) => {
  const league = command.league
    ? await scope.tournaments.leagueByPandascoreId(command.league.pandascoreId)
    : null;

  const leagueName = league?.name ?? command.league?.name ?? null;

  const teams = await scope.rosters.teamIdsByPandascoreIds(
    (command.expectedRoster ?? []).flatMap(({ team }) =>
      team.pandascoreId === undefined ? [] : [team.pandascoreId],
    ),
  );

  return {
    beginAt: command.beginAt ?? null,
    endAt: command.endAt ?? null,
    eventName: eventDisplayName({
      leagueName,
      serieName: command.serie?.fullName ?? null,
      stageName: command.name,
    }),
    leagueId: league?.id ?? null,
    leagueName,
    stageName: command.name,
    teamIds: [...new Set(teams.values())],
  } satisfies ProviderStage;
};

const providerName = ({ eventName, stageName }: ProviderStage) =>
  eventName.toLowerCase().endsWith(stageName.toLowerCase())
    ? eventName
    : `${eventName} ${stageName}`;

interface SyncTarget {
  kind: "target";
  tournament: Tournament | null;
  claimed: boolean;
  merge: { merged: MergedDuplicate; preclaims: ReadonlyMap<number, string> } | null;
}

const newStage = { claimed: false, kind: "target", merge: null, tournament: null } as const;

const proposeLink = async (
  scope: CompetitionWriteScope,
  diagnostics: CompetitionDiagnostics,
  command: UpsertTournamentCommand,
  stage: ProviderStage,
  match: Extract<CounterpartMatch, { kind: "ambiguous" }>,
) => {
  const status = await scope.linkProposals.status(command.pandascoreId);

  if (status === "rejected") {
    return newStage;
  }

  const { best } = match;

  if (status === null) {
    await scope.linkProposals.propose({
      candidates: match.candidates.map(({ id, confidence }) => ({ confidence, tournamentId: id })),
      confidence: best.confidence,
      pandascoreId: command.pandascoreId,
      pandascoreName: providerName(stage),
      tournamentId: best.id,
    });
  }

  diagnostics.warn("A PandaScore stage may be a manual one; staff review the link", {
    confidence: best.confidence,
    pandascoreId: command.pandascoreId,
    tournamentId: best.id,
  });

  return {
    kind: "proposed",
    link: {
      confidence: best.confidence,
      created: status === null,
      pandascoreId: command.pandascoreId,
      tournamentId: best.id,
    } satisfies ProposedLink,
  } as const;
};

const claimManual = async (
  scope: CompetitionWriteScope,
  command: UpsertTournamentCommand,
  manualId: string,
) => {
  const manual = await scope.tournaments.load(manualId);

  if (!manual) {
    throw new NotFoundError(`Tournament with id "${manualId}" was not found.`);
  }

  claimForPandascore(manual, command.pandascoreId, command.endAt ?? null);

  return manual;
};

const counterpartTarget = async (
  scope: CompetitionWriteScope,
  diagnostics: CompetitionDiagnostics,
  command: UpsertTournamentCommand,
) => {
  const stage = await providerStage(scope, command);
  const window = counterpartSearchWindow(stage);

  if (!window) {
    return newStage;
  }

  const match = findManualCounterpart(stage, await scope.tournaments.manualCandidates(window));

  switch (match.kind) {
    case "none": {
      return newStage;
    }

    case "safe": {
      const tournament = await claimManual(scope, command, match.best.id);

      return { claimed: true, kind: "target", merge: null, tournament } satisfies SyncTarget;
    }

    case "ambiguous": {
      return await proposeLink(scope, diagnostics, command, stage, match);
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
  linkTournamentId: string | undefined,
) => {
  const link = linkTournamentId === undefined || linkTournamentId === "" ? null : linkTournamentId;
  const synced = await scope.tournaments.byPandascoreId(command.pandascoreId);

  if (synced && (link === null || synced.id === link)) {
    return { claimed: false, kind: "target", merge: null, tournament: synced } satisfies SyncTarget;
  }

  if (link !== null) {
    const merge = synced ? await mergeDuplicateStage(scope, synced, link) : null;
    const tournament = await claimManual(scope, command, link);

    return { claimed: true, kind: "target", merge, tournament } satisfies SyncTarget;
  }

  return await counterpartTarget(scope, diagnostics, command);
};

const keepsStaffEvent = async (
  events: EventWriter,
  tournament: Tournament,
  command: UpsertTournamentCommand,
) => {
  const serieEvent = command.serie ? await events.bySerieId(command.serie.pandascoreId) : null;

  if (!serieEvent || serieEvent.id === tournament.event.id) {
    return false;
  }

  const event = await events.load(tournament.event.id);
  const stages = await events.stages(tournament.event.id);

  return (
    event === null ||
    !ownsEvent(
      event,
      stages.map(({ id }) => id),
      tournament,
    )
  );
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

    if (
      !isStaffField(tournament, "winner") &&
      roster.team.pandascoreId === command.winnerPandascoreTeamId
    ) {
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
  const target = await syncTarget(scope, diagnostics, command, linkTournamentId);

  if (target.kind === "proposed") {
    return target;
  }

  const league = command.league ? await applyLeague(scope, command.league) : null;
  const existing = target.tournament;

  if (existing) {
    assertPandascoreUpsertAllowed(existing, command.pandascoreId);
  }

  if (
    existing &&
    target.claimed &&
    !isStaffField(existing, "event") &&
    (await keepsStaffEvent(scope.events, existing, command))
  ) {
    markStaffFields(existing, ["event"]);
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

  const merged = target.merge?.merged ?? null;

  return {
    kind: "applied" as const,
    merged,
    preclaims: target.merge?.preclaims ?? new Map<number, string>(),
    stageIds: [
      ...new Set([
        tournament.id,
        ...siblings.map((stage) => stage.id),
        ...(merged ? [merged.stageId] : []),
      ]),
    ],
    tournament,
  };
};
