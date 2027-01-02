import type { TournamentDetail, TournamentEventDetail } from "@sarpbc/types";
import {
  participantName,
  playerPath,
  teamPath,
  tournamentEventPath,
  tournamentStageLabel,
  tournamentStagePath,
  isNonEmptyString,
  isNonEmptyDateInput,
} from "@sarpbc/utils";
import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { formatPrizepool } from "~/utils/currency-formatter";
import { resolveSiteUrl } from "~/utils/site-url";
import { getTournamentStatus } from "~/utils/tournament-status";
import type { TournamentStatus } from "~/utils/tournament-status";
import { SCHEMA_ORG } from "./json-ld";
import type { JsonLdNode } from "./json-ld";

const ROCKET_LEAGUE_SPORT = "Rocket League";

const TOURNAMENT_FORMATS = ["online", "offline", "online/offline"] as const;

type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

const FORMAT_LABEL = {
  offline: "LAN",
  online: "Online",
  "online/offline": "Online & LAN",
} as const satisfies Record<TournamentFormat, string>;

interface SportsOrganizationLd extends JsonLdNode {
  "@type": "SportsOrganization";
  name: string;
  url?: string;
}

interface SportsTeamLd extends JsonLdNode {
  "@type": "SportsTeam";
  name: string;
  url?: string;
}

interface PersonLd extends JsonLdNode {
  "@type": "Person";
  name: string;
  url?: string;
}

type CompetitorLd = SportsTeamLd | PersonLd;

interface VirtualLocationLd extends JsonLdNode {
  "@type": "VirtualLocation";
  url: string;
}

interface PostalAddressLd extends JsonLdNode {
  "@type": "PostalAddress";
  addressCountry: string;
}

interface PlaceLd extends JsonLdNode {
  "@type": "Place";
  name: string;
  address: PostalAddressLd;
}

interface PropertyValueLd extends JsonLdNode {
  "@type": "PropertyValue";
  name: string;
  value: string;
}

type SportsEventLocationLd = VirtualLocationLd | PlaceLd | (VirtualLocationLd | PlaceLd)[];

interface SportsEventLd extends JsonLdNode {
  "@type": "SportsEvent";
  url: string;
  name: string;
  sport: string;
  startDate?: string;
  endDate?: string;
  eventStatus?: string;
  eventAttendanceMode: string;
  location: SportsEventLocationLd;
  organizer?: SportsOrganizationLd;
  image?: string;
  description?: string;
  award?: string;
  competitor?: CompetitorLd[];
  performer?: CompetitorLd[];
  additionalProperty?: PropertyValueLd[];
}

const tournamentFormats: readonly string[] = TOURNAMENT_FORMATS;

const isTournamentFormat = (value: string): value is TournamentFormat =>
  tournamentFormats.includes(value);

const toIsoDate = (value: Date | string | undefined | null) => {
  const date = isNonEmptyDateInput(value) ? new Date(value) : undefined;

  return date === undefined || Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const EVENT_SCHEDULED = `${SCHEMA_ORG}/EventScheduled`;

const formatLabel = (type: string | null) =>
  isNonEmptyString(type) && isTournamentFormat(type) ? FORMAT_LABEL[type] : undefined;

const virtualLocation = (url: string) =>
  ({ "@type": "VirtualLocation", url }) satisfies VirtualLocationLd;

const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

const countryPlace = (country: string | null | undefined) => {
  const code = country?.trim().toUpperCase();

  return isNonEmptyString(code) && /^[A-Z]{2}$/u.test(code)
    ? ({
        "@type": "Place",
        address: { "@type": "PostalAddress", addressCountry: code },
        name: COUNTRY_NAMES.of(code) ?? code,
      } satisfies PlaceLd)
    : undefined;
};

const onlineVenue = (url: string) => ({
  eventAttendanceMode: `${SCHEMA_ORG}/OnlineEventAttendanceMode`,
  location: virtualLocation(url),
});

// WARNING: Google rejects a VirtualLocation without eventAttendanceMode and a Place without an address, so emit mode and location together.
const eventVenue = (type: string | null, country: string | null | undefined, url: string) => {
  const place = countryPlace(country);

  if (!isNonEmptyString(type) || !isTournamentFormat(type) || !place) {
    return onlineVenue(url);
  }

  switch (type) {
    case "online": {
      return onlineVenue(url);
    }

    case "offline": {
      return {
        eventAttendanceMode: `${SCHEMA_ORG}/OfflineEventAttendanceMode`,
        location: place,
      };
    }

    case "online/offline": {
      return {
        eventAttendanceMode: `${SCHEMA_ORG}/MixedEventAttendanceMode`,
        location: [virtualLocation(url), place],
      };
    }

    default: {
      const _exhaustive: never = type;

      return _exhaustive;
    }
  }
};

export const getTournamentChampion = (tournament: Pick<TournamentDetail, "winner">) => {
  const { winner } = tournament;

  if (!winner) {
    return null;
  }

  const listed = winner.team ? Boolean(winner.team.slug) : winner.players.length > 0;

  return listed ? winner : null;
};

const competitorFromTournament = (tournament: Pick<TournamentDetail, "participants">) => {
  const competitors = new Map<string, CompetitorLd>();

  for (const participant of tournament.participants) {
    const { team } = participant;

    if (!team) {
      for (const player of participant.players) {
        competitors.set(player.id, {
          "@type": "Person",
          name: player.name,
          url: `${SITE_ORIGIN}${playerPath(player.slug)}`,
        } satisfies PersonLd);
      }

      continue;
    }

    const name = team.name.trim();

    if (!name || competitors.has(team.id)) {
      continue;
    }

    competitors.set(team.id, {
      "@type": "SportsTeam",
      name,
      url: team.slug ? `${SITE_ORIGIN}${teamPath(team.slug)}` : undefined,
    } satisfies SportsTeamLd);
  }

  return competitors.size === 0
    ? undefined
    : [...competitors.values()].toSorted((a, b) => a.name.localeCompare(b.name));
};

const additionalProperties = (prizepool: string | undefined, format: string | undefined) => {
  const properties: PropertyValueLd[] = [];

  if (isNonEmptyString(prizepool)) {
    properties.push({
      "@type": "PropertyValue",
      name: "Prize pool",
      value: prizepool,
    });
  }

  if (isNonEmptyString(format)) {
    properties.push({
      "@type": "PropertyValue",
      name: "Format",
      value: format,
    });
  }

  return properties.length > 0 ? properties : undefined;
};

const buildDescription = (parts: {
  leagueName?: string;
  format?: string;
  prizepool?: string;
  championName?: string;
  status: TournamentStatus | null;
}) => {
  const sentences: string[] = [];
  const leagueSuffix = isNonEmptyString(parts.leagueName) ? ` (${parts.leagueName})` : "";
  sentences.push(`Rocket League tournament${leagueSuffix}`);

  if (parts.status === "finished") {
    sentences.push("This event has finished");
  } else if (parts.status === "live") {
    sentences.push("This event is live");
  }

  if (isNonEmptyString(parts.format)) {
    sentences.push(`Format: ${parts.format}`);
  }

  if (isNonEmptyString(parts.prizepool)) {
    sentences.push(`Prize pool: ${parts.prizepool}`);
  }

  if (isNonEmptyString(parts.championName)) {
    sentences.push(`Champion: ${parts.championName}`);
  }

  return `${sentences.join(". ")}.`;
};

const organizerFor = (league: { name: string; url?: string | null } | null | undefined) => {
  const name = league?.name?.trim();

  return isNonEmptyString(name)
    ? ({
        "@type": "SportsOrganization",
        name,
        url: resolveSiteUrl(league?.url),
      } satisfies SportsOrganizationLd)
    : undefined;
};

export const buildTournamentSportsEvent = (tournament: TournamentDetail) => {
  const url = `${SITE_ORIGIN}${tournamentStagePath(tournament.event.slug, tournament.slug)}`;
  const status = getTournamentStatus(tournament);
  const prizepool = formatPrizepool(tournament.prizepool) || undefined;
  const format = formatLabel(tournament.type);
  const champion = getTournamentChampion(tournament);
  const image = resolveSiteUrl(tournament.imageUrl) ?? resolveSiteUrl(tournament.league?.imageUrl);
  const organizerName = tournament.league?.name?.trim();
  const competitors = competitorFromTournament(tournament);
  const venue = eventVenue(tournament.type, tournament.country, url);

  return {
    "@context": SCHEMA_ORG,
    "@id": url,
    "@type": "SportsEvent",
    additionalProperty: additionalProperties(prizepool, format),
    award: prizepool,
    competitor: competitors,
    description: buildDescription({
      championName: champion ? participantName(champion) : undefined,
      format,
      leagueName: organizerName,
      prizepool,
      status,
    }),
    endDate: toIsoDate(tournament.endAt),
    eventAttendanceMode: venue.eventAttendanceMode,
    eventStatus: status === null ? undefined : EVENT_SCHEDULED,
    image,
    location: venue.location,
    name: tournamentStageLabel(tournament),
    organizer: organizerFor(tournament.league),
    performer: competitors,
    sport: ROCKET_LEAGUE_SPORT,
    startDate: toIsoDate(tournament.beginAt),
    url,
  } satisfies SportsEventLd;
};

/** The SportsEvent of a multi-stage event. */
export const buildEventSportsEvent = (event: TournamentEventDetail) => {
  const url = `${SITE_ORIGIN}${tournamentEventPath(event.slug)}`;
  const status = getTournamentStatus(event);
  const prizepool = formatPrizepool(event.prizepool) || undefined;
  const format = formatLabel(event.type);
  const country = event.stages.find((stage) => isNonEmptyString(stage.country))?.country;
  const venue = eventVenue(event.type, country, url);
  const organizer = organizerFor(event.league);

  return {
    "@context": SCHEMA_ORG,
    "@id": url,
    "@type": "SportsEvent",
    additionalProperty: additionalProperties(prizepool, format),
    description: buildDescription({ format, leagueName: organizer?.name, prizepool, status }),
    endDate: toIsoDate(event.endAt),
    eventAttendanceMode: venue.eventAttendanceMode,
    eventStatus: status === null ? undefined : EVENT_SCHEDULED,
    image: resolveSiteUrl(event.logoUrl) ?? resolveSiteUrl(event.league?.imageUrl),
    location: venue.location,
    name: event.name,
    organizer,
    sport: ROCKET_LEAGUE_SPORT,
    startDate: toIsoDate(event.beginAt),
    url,
  } satisfies SportsEventLd;
};

interface MatchSportsEventInput {
  url: string;
  name: string;
  beginAt?: Date | string | null;
  endAt?: Date | string | null;
  stage: {
    label: string;
    type?: string | null;
    country?: string | null;
    league?: { name: string; url?: string | null } | null;
  };
  teams: { name: string; slug?: string | null }[];
  result: { teamA: string; scoreA: number; teamB: string; scoreB: number } | null;
}

const matchDescription = ({ name, result, stage }: MatchSportsEventInput) =>
  result
    ? `Final score: ${result.teamA} ${result.scoreA}-${result.scoreB} ${result.teamB}. Rocket League series played in ${stage.label}.`
    : `${name}: Rocket League series in ${stage.label}.`;

export const buildMatchSportsEvent = (match: MatchSportsEventInput) => {
  const venue = eventVenue(match.stage.type ?? null, match.stage.country, match.url);

  const competitors = match.teams.map(
    (team) =>
      ({
        "@type": "SportsTeam",
        name: team.name,
        url: isNonEmptyString(team.slug) ? `${SITE_ORIGIN}${teamPath(team.slug)}` : undefined,
      }) satisfies SportsTeamLd,
  );

  return {
    "@context": SCHEMA_ORG,
    "@id": match.url,
    "@type": "SportsEvent",
    competitor: competitors.length > 0 ? competitors : undefined,
    description: matchDescription(match),
    endDate: toIsoDate(match.endAt),
    eventAttendanceMode: venue.eventAttendanceMode,
    eventStatus: EVENT_SCHEDULED,
    location: venue.location,
    name: match.name,
    organizer: organizerFor(match.stage.league ?? null),
    sport: ROCKET_LEAGUE_SPORT,
    startDate: toIsoDate(match.beginAt),
    url: match.url,
  } satisfies SportsEventLd;
};
