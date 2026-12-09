import type { TournamentEventRef } from "@sarpbc/types";
import { wrap } from "@mikro-orm/core";
import { log } from "evlog";
import type { League as LeagueRow } from "./league.entity";
import type { TournamentEvent as TournamentEventRow } from "./tournament-event.entity";
import type { TournamentParticipant as TournamentParticipantRow } from "./tournament-participant.entity";
import type { Tournament as TournamentRow } from "./tournament.entity";
import type { Match as MatchRow } from "./match.entity";
import { League } from "../../domain/league";
import { placeSides } from "../../domain/bracket";
import { Match, matchPublicSlug } from "../../domain/match";
import type { PendingSide } from "../../domain/match";
import { Tournament } from "../../domain/tournament";
import { TournamentParticipant } from "../../domain/tournament-participant";
import { TournamentEvent, toEventRef } from "../../domain/tournament-event";
import { teamNameAt, toPlayer, toTeam } from "../../../roster/infrastructure/roster-persistence";
import { teamAt } from "../../../roster/domain/team-alias";

export const toLeague = (row: LeagueRow) =>
  Object.assign(new League(), {
    createdAt: row.createdAt,
    id: row.id,
    imageUrl: row.imageUrl,
    modifiedAt: row.modifiedAt,
    name: row.name,
    pandascoreId: row.pandascoreId,
    slug: row.slug,
    sourceUrl: row.sourceUrl,
    staffFields: row.staffFields ?? [],
    updatedAt: row.updatedAt,
    url: row.url,
  });

export const toTournamentEvent = (row: TournamentEventRow) =>
  Object.assign(new TournamentEvent(), {
    createdAt: row.createdAt,
    id: row.id,
    league: row.league ? toLeague(row.league) : null,
    name: row.name,
    pandascoreSerieId: row.pandascoreSerieId,
    slug: row.slug,
    sourceUrl: row.sourceUrl,
    staffFields: row.staffFields ?? [],
    streams: row.streams ?? [],
    updatedAt: row.updatedAt,
  });

export const MATCH_TOURNAMENT_POPULATE = ["tournament.league", "tournament.event"] as const;

export const WON_POPULATE = ["league", "event", "winner.team", "winner.players"] as const;

export const TOURNAMENT_POPULATE = [
  ...WON_POPULATE,
  "participants.team",
  "participants.players",
] as const;

export const MATCH_WRITE_POPULATE = [
  ...MATCH_TOURNAMENT_POPULATE,
  "participants.team",
  "participants.players",
  "winner.team",
  "winner.players",
  "results.participant",
  "previousMatches.previousMatch",
] as const;

const eventRefOf = (row: TournamentEventRow) => {
  // WARNING: an unpopulated reference silently maps to an empty slug and breaks every public URL.
  if (!wrap(row).isInitialized()) {
    throw new Error(`Tournament event ${row.id} is not populated`);
  }

  return toEventRef(row) satisfies TournamentEventRef;
};

const stageDate = (tournament: TournamentRow) =>
  wrap(tournament).isInitialized() ? tournament.beginAt : null;

export const toParticipant = (row: TournamentParticipantRow, at?: Date | null) => {
  const { team } = row;
  const tournament: TournamentRow | undefined = row.tournament;

  const loaded =
    wrap(row).isInitialized() &&
    tournament !== undefined &&
    (team ? wrap(team).isInitialized() : row.players.isInitialized());

  if (!loaded) {
    log.warn({ component: "CompetitionMapper", participantId: row.id, skipped: "participant" });

    return null;
  }

  return Object.assign(new TournamentParticipant(), {
    createdAt: row.createdAt,
    id: row.id,
    players: row.players.isInitialized()
      ? row.players
          .getItems()
          .filter((player) => wrap(player).isInitialized())
          .map(toPlayer)
      : [],
    rosterSourceUrl: row.rosterSourceUrl,
    team: team ? teamAt(toTeam(team, false), at === undefined ? stageDate(tournament) : at) : null,
    tournamentId: tournament.id,
    updatedAt: row.updatedAt,
  });
};

const matchDate = (row: MatchRow) => row.beginAt ?? stageDate(row.tournament);

const toPendingSides = (row: MatchRow, participants: readonly TournamentParticipant[]) => {
  if (!row.previousMatches.isInitialized()) {
    return [];
  }

  const sides = placeSides(participants, row.firstSideEmpty);

  return row.previousMatches.getItems().flatMap(({ previousMatch: feeder, slot }) => {
    if (
      sides[slot] !== null ||
      !wrap(feeder).isInitialized() ||
      feeder.winner !== null ||
      !feeder.participants.isInitialized()
    ) {
      return [];
    }

    const [first, second, ...others] = feeder.participants
      .getItems()
      .flatMap((participant) => toParticipant(participant, matchDate(row)) ?? []);

    return first !== undefined && second !== undefined && others.length === 0
      ? [{ candidates: [first, second], slot } satisfies PendingSide]
      : [];
  });
};

const toTournamentSummary = (row: TournamentRow) => ({
  beginAt: row.beginAt,
  country: row.country,
  event: eventRefOf(row.event),
  eventStreams: row.event.streams ?? [],
  id: row.id,
  league: row.league ? toLeague(row.league) : null,
  name: row.name,
  pandascoreId: row.pandascoreId,
  pickemsEnabled: row.pickemsEnabled,
  slug: row.slug,
  source: row.source,
  streams: row.streams ?? [],
  type: row.type,
});

export const toMatch = (row: MatchRow) => {
  const participants = row.participants.isInitialized()
    ? row.participants
        .getItems()
        .flatMap((participant) => toParticipant(participant, matchDate(row)) ?? [])
    : [];

  return Object.assign(new Match(), {
    beginAt: row.beginAt,
    createdAt: row.createdAt,
    endAt: row.endAt,
    firstSideEmpty: row.firstSideEmpty,
    // WARNING: no read populates the forfeiter relation; it is always one of the participants.
    forfeitedBy: participants.find((p) => p.id === row.forfeitedBy?.id) ?? null,
    id: row.id,
    name: row.name,
    numberOfGames: row.numberOfGames,
    officialStreams: row.officialStreams ?? [],
    pandascoreId: row.pandascoreId,
    participants,
    pendingSides: toPendingSides(row, participants),
    previousMatches: row.previousMatches.isInitialized()
      ? row.previousMatches.getItems().map((r) => ({
          id: r.id,
          match: { id: row.id },
          previousMatch: { id: r.previousMatch.id },
          slot: r.slot,
          type: r.type,
        }))
      : [],
    publicId: row.publicId,
    results: row.results.isInitialized()
      ? row.results.getItems().map((r) => ({
          id: r.id,
          match: { id: row.id },
          participant: { id: r.participant.id },
          score: r.score,
        }))
      : [],
    source: row.source,
    sourceUrl: row.sourceUrl,
    staffFields: row.staffFields ?? [],
    status: row.status,
    streams: row.streams ?? [],
    tournament: toTournamentSummary(row.tournament),
    updatedAt: row.updatedAt,
    vods: row.vods ?? [],
    winner: row.winner ? toParticipant(row.winner, matchDate(row)) : null,
  });
};

export const toTournament = (row: TournamentRow) =>
  Object.assign(new Tournament(), {
    beginAt: row.beginAt,
    country: row.country,
    createdAt: row.createdAt,
    description: row.description,
    endAt: row.endAt,
    event: eventRefOf(row.event),
    eventStreams: row.event.streams ?? [],
    format: row.format,
    hasBracket: row.hasBracket,
    id: row.id,
    imageUrl: row.imageUrl,
    league: row.league ? toLeague(row.league) : null,
    matches: row.matches.isInitialized() ? row.matches.getItems().map(toMatch) : [],
    name: row.name,
    pandascoreId: row.pandascoreId,
    participants: row.participants.isInitialized()
      ? row.participants.getItems().flatMap((participant) => toParticipant(participant) ?? [])
      : [],
    pickemsEnabled: row.pickemsEnabled,
    prizepool: row.prizepool,
    slug: row.slug,
    source: row.source,
    sourceUrl: row.sourceUrl,
    staffFields: row.staffFields ?? [],
    streams: row.streams ?? [],
    tier: row.tier,
    type: row.type,
    updatedAt: row.updatedAt,
    winner: row.winner ? toParticipant(row.winner) : null,
    winnerType: row.winnerType,
  });

export const toMatchSlug = (row: MatchRow) => {
  const loaded = wrap(row).isInitialized();

  const rowTournament: TournamentRow | undefined = row.tournament;

  const tournament =
    loaded && rowTournament !== undefined && wrap(rowTournament).isInitialized()
      ? rowTournament
      : null;

  const event = tournament && wrap(tournament.event).isInitialized() ? tournament.event : null;

  return matchPublicSlug({
    name: row.name,
    participants:
      loaded && row.participants.isInitialized()
        ? row.participants.getItems().map((participant) => ({
            players: participant.players.isInitialized() ? participant.players.getItems() : [],
            team: participant.team && {
              name: teamNameAt(participant.team, loaded ? matchDate(row) : null),
            },
          }))
        : [],
    tournament: { event: { slug: event?.slug ?? "" }, slug: tournament?.slug ?? "" },
  });
};
