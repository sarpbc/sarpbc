import { RANKING_SIZE } from "@sarpbc/types";
import type {
  Ranking,
  RankingEntry,
  RankingEvent,
  RankingPlace,
  RankingRegion,
  RankingResult,
  RankingSettings,
} from "@sarpbc/types";
import {
  ageShare,
  creditedTeam,
  knownRoster,
  placementShare,
  placements,
  REGIONAL_LEAGUE_SLUGS,
  windowStart,
} from "../domain/ranking";
import type {
  ActiveContract,
  EventPlayer,
  RankingSources,
  RankingWeights,
  WindowEvent,
} from "./ports";

interface EarnedResult {
  event: WindowEvent;
  teamId: string;
  place: RankingPlace;
  points: number;
  roster: readonly string[] | null;
}

const newestFirst = (a: Pick<EarnedResult, "event" | "points">, b: typeof a) =>
  b.event.endAt.getTime() - a.event.endAt.getTime() || b.points - a.points;

const eventTeamKey = (eventId: string, teamId: string) => `${eventId}:${teamId}`;

const rosterIndex = (rows: readonly EventPlayer[]) => {
  const index = new Map<string, Set<string>>();

  for (const { eventId, teamId, playerId } of rows) {
    const key = eventTeamKey(eventId, teamId);
    index.set(key, (index.get(key) ?? new Set()).add(playerId));
  }

  return (eventId: string, teamId: string) => [...(index.get(eventTeamKey(eventId, teamId)) ?? [])];
};

const isOpenAt = (contract: ActiveContract, at: Date) =>
  contract.startDate <= at && (contract.endDate === null || contract.endDate > at);

const contractedPlayers = (contracts: readonly ActiveContract[], teamId: string, at: Date) => [
  ...new Set(
    contracts.flatMap((contract) =>
      contract.teamId === teamId && isOpenAt(contract, at) ? [contract.playerId] : [],
    ),
  ),
];

export class RankingService {
  constructor(
    private readonly sources: RankingSources,
    private readonly weights: RankingWeights,
  ) {}

  async ranking(now = new Date(), region: RankingRegion | null = null) {
    const settings = await this.weights.settings();
    const events = await this.windowEvents(settings, now);
    const contracts = await this.sources.activeContracts(windowStart(now, settings.expiryMonths));
    const results = await this.results(events, contracts, settings, now);
    const currentContracts = contracts.filter((contract) => isOpenAt(contract, now));

    const currentTeams = new Map(
      currentContracts.map(({ playerId, teamId }) => [playerId, teamId]),
    );

    const credited = results.flatMap(({ roster, points, ...result }) => {
      const credit = roster && creditedTeam(roster, currentTeams, settings);

      return credit
        ? [{ ...result, creditedTo: credit.teamId, points: points * credit.share }]
        : [];
    });

    const credits = [...Map.groupBy(credited, ({ creditedTo }) => creditedTo)]
      .flatMap(([teamId, earned]) => {
        const points = Math.round(earned.reduce((sum, result) => sum + result.points, 0));

        return points > 0 ? [{ earned: earned.toSorted(newestFirst), points, teamId }] : [];
      })
      .toSorted((a, b) => b.points - a.points || a.teamId.localeCompare(b.teamId));

    const regionTeams =
      region &&
      (await this.teamsOf(
        region,
        credits.map(({ teamId }) => teamId),
      ));

    const totals = regionTeams ? credits.filter(({ teamId }) => regionTeams.has(teamId)) : credits;

    const listed = totals.filter(
      ({ points }) => totals.findIndex((other) => other.points === points) < RANKING_SIZE,
    );

    const listedIds = new Set(listed.map(({ teamId }) => teamId));
    const roster = currentContracts.filter(({ teamId }) => listedIds.has(teamId));

    const [teams, players] = await Promise.all([
      this.sources.teams([
        ...new Set([...listedIds, ...listed.flatMap(({ earned }) => earned.map((r) => r.teamId))]),
      ]),
      this.sources.players([...new Set(roster.map(({ playerId }) => playerId))]),
    ]);

    const teamById = new Map(teams.map((team) => [team.id, team]));

    const entries = listed.flatMap(({ teamId, points, earned }) => {
      const team = teamById.get(teamId);

      if (!team) {
        return [];
      }

      const { id: _id, ...shown } = team;

      const playerIds = new Set(
        roster.filter((contract) => contract.teamId === teamId).map(({ playerId }) => playerId),
      );

      return [
        {
          players: players
            .filter(({ id }) => playerIds.has(id))
            .map(({ name, slug }) => ({ name, slug })),
          points,
          rank: totals.findIndex((other) => other.points === points) + 1,
          results: earned.map(
            (result) =>
              ({
                event: { name: result.event.name, slug: result.event.slug },
                place: result.place,
                points: Math.round(result.points),
                teamName: teamById.get(result.teamId)?.name ?? team.name,
              }) satisfies RankingResult,
          ),
          team: shown,
        } satisfies RankingEntry,
      ];
    });

    return { entries } satisfies Ranking;
  }

  async events(now = new Date()) {
    const settings = await this.weights.settings();
    const events = await this.windowEvents(settings, now);
    const contracts = await this.sources.activeContracts(windowStart(now, settings.expiryMonths));
    const results = await this.results(events, contracts, settings, now);
    const missing = results.filter(({ roster }) => roster === null);
    const teams = await this.sources.teams([...new Set(missing.map(({ teamId }) => teamId))]);
    const nameById = new Map(teams.map(({ id, name }) => [id, name]));

    return events.map(
      ({ endAt, ...event }) =>
        ({
          ...event,
          endAt: endAt.toISOString(),
          missingRosters: missing
            .filter((result) => result.event.id === event.id)
            .flatMap(({ teamId }) => nameById.get(teamId) ?? []),
        }) satisfies RankingEvent,
    );
  }

  private async teamsOf(region: RankingRegion, teamIds: string[]) {
    const leagues = await this.sources.latestLeagues(teamIds, Object.values(REGIONAL_LEAGUE_SLUGS));

    return new Set(
      leagues.flatMap(({ teamId, leagueSlug }) =>
        leagueSlug === REGIONAL_LEAGUE_SLUGS[region] ? [teamId] : [],
      ),
    );
  }

  private async windowEvents(settings: RankingSettings, now: Date) {
    return await this.sources.events(windowStart(now, settings.expiryMonths), now);
  }

  private async results(
    events: readonly WindowEvent[],
    contracts: readonly ActiveContract[],
    settings: RankingSettings,
    now: Date,
  ) {
    const categories = await this.weights.categories();
    const pointsByCategory = new Map(categories.map(({ id, points }) => [id, points]));

    const counted = events.flatMap((event) => {
      const points = event.categoryId === null ? 0 : (pointsByCategory.get(event.categoryId) ?? 0);

      return points > 0 ? [{ event, value: points * ageShare(event.endAt, now, settings) }] : [];
    });

    const ids = counted.map(({ event }) => event.id);

    const [series, lineups, stageRosters] = await Promise.all([
      this.sources.series(ids),
      this.sources.lineups(ids),
      this.sources.stageRosters(ids),
    ]);

    const lineupOf = rosterIndex(lineups);
    const stageRosterOf = rosterIndex(stageRosters);
    const seriesByEvent = Map.groupBy(series, ({ eventId }) => eventId);

    return counted.flatMap(({ event, value }) =>
      placements(seriesByEvent.get(event.id) ?? []).flatMap(({ teamId, place }) => {
        const points = value * placementShare(place, settings);

        return points > 0
          ? [
              {
                event,
                place,
                points,
                roster: knownRoster([
                  lineupOf(event.id, teamId),
                  stageRosterOf(event.id, teamId),
                  contractedPlayers(contracts, teamId, event.endAt),
                ]),
                teamId,
              } satisfies EarnedResult,
            ]
          : [];
      }),
    );
  }
}
