import type { MaybeRef } from "vue";
import type { ProfileMatchListItem } from "@sarpbc/types";
import {
  isMatchFinished,
  isMatchLive,
  isMatchStarted,
  isNonEmptyDateInput,
  isNonEmptyString,
  tournamentStagePath,
} from "@sarpbc/utils";
import type { EntityEventListItem, EntityKind, EntityTrophyListItem } from "~/types/entity";
import type { Tournament } from "~/types/tournament";
import { getTournamentStatus } from "~/utils/tournament-status";
import type { TournamentStatus } from "~/utils/tournament-status";

const PAST_ENTRIES_LIMIT = 10;

const LIVE_STATUSES = new Set(["running", "live", "in_progress"]);

interface Timed {
  beginAt?: Date | string | null;
  endAt?: Date | string | null;
}

const timeOf = (value: Date | string | null | undefined) =>
  isNonEmptyDateInput(value) ? new Date(value).getTime() : 0;

const byBeginAtAsc = (a: Timed, b: Timed) => timeOf(a.beginAt) - timeOf(b.beginAt);

const byEndAtDesc = (a: Timed, b: Timed) =>
  (timeOf(b.endAt) || timeOf(b.beginAt)) - (timeOf(a.endAt) || timeOf(a.beginAt));

const sections = <T extends Timed>(live: T[], upcoming: T[], past: T[]) => ({
  live: live.toSorted(byBeginAtAsc),
  past: past.toSorted(byEndAtDesc).slice(0, PAST_ENTRIES_LIMIT),
  upcoming: upcoming.toSorted(byBeginAtAsc),
});

const FETCH = {
  player: {
    matches: getPlayerMatches,
    tournaments: getPlayerTournaments,
    trophies: getPlayerTrophies,
  },
  team: { matches: getTeamMatches, tournaments: getTeamTournaments, trophies: getTeamTrophies },
} satisfies Record<
  EntityKind,
  {
    matches: (id: string) => Promise<ProfileMatchListItem[]>;
    tournaments: (id: string) => Promise<Tournament[]>;
    trophies: (id: string) => Promise<Tournament[]>;
  }
>;

const useEntityData = <T>(
  key: string,
  entityId: MaybeRef<string | undefined>,
  load: (id: string) => Promise<T>,
  empty: () => T,
) => {
  const idRef = toRef(entityId);

  const { data, pending, error, refresh } = useAsyncData(
    () => `${key}-${idRef.value ?? "unknown"}`,
    async () => (isNonEmptyString(idRef.value) ? await load(idRef.value) : empty()),
    { default: empty, watch: [idRef] },
  );

  return { data, error, pending, refresh };
};

const sectionRefs = <T>(data: Ref<{ live: T[]; past: T[]; upcoming: T[] }>) => ({
  live: computed(() => data.value.live),
  past: computed(() => data.value.past),
  upcoming: computed(() => data.value.upcoming),
});

const emptySections = () => ({ live: [], past: [], upcoming: [] });

const isLive = (match: ProfileMatchListItem, now: number) =>
  (isNonEmptyString(match.status) && LIVE_STATUSES.has(match.status)) || isMatchLive(match, now);

const splitMatches = (matches: ProfileMatchListItem[], now: number) => {
  const live = matches.filter((match) => isLive(match, now));

  const past = matches.filter(
    (match) => isMatchFinished(match) || (isMatchStarted(match, now) && !isLive(match, now)),
  );

  return sections(
    live,
    matches.filter((match) => !live.includes(match) && !past.includes(match)),
    past,
  );
};

export const useEntityMatches = (kind: EntityKind, entityId: MaybeRef<string | undefined>) => {
  const { data, pending, error, refresh } = useEntityData<ReturnType<typeof splitMatches>>(
    `${kind}-matches`,
    entityId,
    async (id) => splitMatches(await FETCH[kind].matches(id), Date.now()),
    emptySections,
  );

  return { error, pending, refresh, ...sectionRefs(data) };
};

const wonBy = (kind: EntityKind, tournament: Tournament, entityId: string) => {
  const winner = tournament.winner instanceof Object ? tournament.winner : undefined;

  switch (kind) {
    case "team": {
      return (winner?.team instanceof Object ? winner.team.id : undefined) === entityId;
    }

    case "player": {
      return winner?.players?.some((player) => player.id === entityId) ?? false;
    }

    default: {
      const exhaustive: never = kind;

      return exhaustive;
    }
  }
};

export const splitTournaments = (
  tournaments: Tournament[],
  isWinner: (tournament: Tournament) => boolean,
  now: number,
) => {
  const items = tournaments.flatMap((tournament) => {
    const status = getTournamentStatus(tournament, now);

    return status === null
      ? []
      : [
          {
            beginAt: tournament.beginAt ?? null,
            endAt: tournament.endAt ?? null,
            event: tournament.event,
            formatLabel: nonDefaultFormatLabel(tournament.format),
            id: tournament.id,
            isWinner: isWinner(tournament),
            name: tournament.name,
            slug: tournament.slug,
            status,
          } satisfies EntityEventListItem,
        ];
  });

  const withStatus = (status: TournamentStatus) => items.filter((item) => item.status === status);

  return sections(withStatus("live"), withStatus("upcoming"), withStatus("finished"));
};

export const useEntityTournaments = (kind: EntityKind, entityId: MaybeRef<string | undefined>) => {
  const { data, pending, error, refresh } = useEntityData<ReturnType<typeof splitTournaments>>(
    `${kind}-tournaments`,
    entityId,
    async (id) =>
      splitTournaments(
        await FETCH[kind].tournaments(id),
        (tournament) => wonBy(kind, tournament, id),
        Date.now(),
      ),
    emptySections,
  );

  return { error, pending, refresh, ...sectionRefs(data) };
};

export const trophyListItem = (tournament: Tournament) =>
  ({
    displayName: tournament.event.name,
    endAt: tournament.endAt ?? null,
    formatLabel: nonDefaultFormatLabel(tournament.format),
    id: tournament.id,
    path: tournamentStagePath(tournament.event.slug, tournament.slug),
  }) satisfies EntityTrophyListItem;

export const useEntityTrophies = (kind: EntityKind, entityId: MaybeRef<string | undefined>) => {
  const { data, pending, error, refresh } = useEntityData<Tournament[]>(
    `${kind}-trophies`,
    entityId,
    async (id) => await FETCH[kind].trophies(id),
    () => [],
  );

  const trophies = computed(() => data.value.map(trophyListItem));

  return { error, pending, refresh, tournaments: data, trophies };
};
