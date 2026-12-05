import { isNonEmptyString } from "@sarpbc/utils";
import { getEventById, pickRandomEvent } from "~/data/career/events";
import { getWorldTeamById } from "~/data/career/world";
import { applyStatDelta, getAgeDecline, getStartingStats } from "~/utils/career/stats";
import { resolveEventOutcome, buildEventOutcomeContext } from "~/utils/career/event-outcome";
import { createCareerWorld, moveUserToTeam, tickNpcRatings } from "~/utils/career/roster";
import {
  computeCircuitPoints,
  computeStateRankings,
  createRng,
  deriveTrophies,
  getSplitFeedback,
  getEventsBeforeStage,
  getTeamRank,
  getWorldsFeedback,
  hashString,
  pickStartingTeam,
  qualifiesForWorlds,
  resolveOffseasonContracts,
  simulateSplitField,
  simulateWorldsField,
  snapshotWorldRanking,
  splitFieldToResult,
  upsertSplitField,
} from "~/utils/career/simulation";
import { pickCareerNickname } from "~/utils/career/nickname";
import type {
  CareerBackground,
  CareerCountry,
  CareerDestiny,
  CareerDestinyLeanings,
  CareerEventOutcome,
  CareerPhase,
  CareerRegion,
  CareerResult,
  CareerRole,
  CareerSeasonRecord,
  CareerSplitRecord,
  CareerState,
  OnboardingStep,
} from "~/types/career";
import {
  DEFAULT_PLAYER_NAME,
  applyDestinyLeanings,
  emptyDestinyLeanings,
  getRecommendedDestiny,
  getRetiredAge,
  getSeasonsPastPeak,
  getSplitNumber,
  SPLITS_PER_SEASON,
} from "~/types/career";

const OFFSEASON_DESTINY_CHOICES = {
  coach: { coach: 2 },
  quit: { quit: 2 },
  streamer: { streamer: 2 },
} as const satisfies Record<string, Partial<CareerDestinyLeanings>>;

type OffseasonDestinyChoiceId = keyof typeof OFFSEASON_DESTINY_CHOICES;

const isOffseasonDestinyChoiceId = (id: string): id is OffseasonDestinyChoiceId =>
  Object.hasOwn(OFFSEASON_DESTINY_CHOICES, id);

type OnboardingAction =
  | { type: "START_ONBOARDING" }
  | { type: "CONTINUE_FROM_MENU" }
  | { type: "SET_ONBOARDING_STEP"; step: OnboardingStep }
  | { type: "SET_PLAYER_NAME"; name: string }
  | { type: "SET_REGION"; region: CareerRegion }
  | { type: "SET_COUNTRY"; country: CareerCountry }
  | { type: "SET_ROLE"; role: CareerRole }
  | { type: "SET_BACKGROUND"; background: CareerBackground }
  | { type: "COMPLETE_ONBOARDING" }
  | { type: "RETURN_TO_MENU" };

type SeasonAction =
  | { type: "START_SEASON" }
  | { type: "RESOLVE_EVENT_CHOICE"; choiceId: string }
  | { type: "CONTINUE_AFTER_EVENT_OUTCOME" }
  | { type: "CONTINUE_AFTER_STAGE_RESULT" }
  | { type: "RESOLVE_OFFSEASON_DESTINY"; choiceId: string }
  | { type: "ACCEPT_OFFER"; teamId: string }
  | { type: "STAY_WITH_TEAM" }
  | { type: "RETIRE_CAREER" };

export type CareerAction = OnboardingAction | SeasonAction;

export interface CareerReduceResult {
  state: CareerState;
  finishedResult: CareerResult | null;
}

const assertNever = (value: never): never => {
  throw new Error(`Unexpected value: ${String(value)}`);
};

export const createInitialCareerState = () => {
  const id = crypto.randomUUID();

  const state: CareerState = {
    background: null,
    country: null,
    currentEventId: null,
    currentSeason: 1,
    currentSplits: [],
    currentStage: "split1",
    currentTeamId: "",
    currentWorlds: null,
    destinyLeanings: emptyDestinyLeanings(),
    eventsQueuedForStage: 0,
    eventsResolvedForStage: 0,
    id,
    isLastChanceOffer: false,
    lastEventOutcome: null,
    offseasonDestinyPending: false,
    onboardingStep: "intro",
    pendingOfferTeamIds: [],
    pendingSkipMajor: false,
    pendingSkipRegionals: 0,
    phase: "menu",
    playerName: "",
    region: null,
    renewalOffered: false,
    result: null,
    resumePhase: null,
    role: null,
    seasonRecords: [],
    stats: { form: 60, morale: 60, rating: 60 },
    usedEventIds: [],
    world: createCareerWorld(id),
  };

  return state;
};

const currentTeamName = (state: CareerState) =>
  getWorldTeamById(state.currentTeamId)?.name ?? state.currentTeamId;

const fieldPlayer = (state: CareerState, skip: { skipRegionals: number; skipMajor: boolean }) => {
  if (!state.role) {
    throw new Error("Career role required for simulation");
  }

  return {
    rating: state.stats.rating,
    role: state.role,
    skipMajor: skip.skipMajor,
    skipRegionals: skip.skipRegionals,
    stats: state.stats,
    teamId: state.currentTeamId,
  };
};

const pickNextEvent = (state: CareerState) => {
  const pool = state.currentStage === "worlds" ? "worlds" : "split";

  const seed = hashString(
    `${state.id}:event:${state.currentSeason}:${state.currentStage}:${state.eventsResolvedForStage}`,
  );

  const event = pickRandomEvent(pool, state.usedEventIds, seed, state.currentSeason);

  return {
    ...state,
    currentEventId: event.id,
    lastEventOutcome: null,
    phase: "event",
    usedEventIds: [...state.usedEventIds, event.id],
  } satisfies CareerState;
};

const startStageEvents = (state: CareerState) => {
  const next = {
    ...state,
    eventsQueuedForStage: getEventsBeforeStage(state.id, state.currentSeason, state.currentStage),
    eventsResolvedForStage: 0,
    pendingSkipMajor: false,
    pendingSkipRegionals: 0,
  };

  return pickNextEvent(next);
};

const beginSeason = (state: CareerState) =>
  startStageEvents({
    ...state,
    currentSplits: [],
    currentStage: "split1",
    currentWorlds: null,
  });

const runStageSimulation = (
  state: CareerState,
  skip: { skipRegionals: number; skipMajor: boolean },
) => {
  const stage = state.currentStage;
  let next = { ...state };

  switch (stage) {
    case "split1":
    case "split2": {
      const split = getSplitNumber(stage) ?? 1;
      const player = fieldPlayer(next, skip);
      const field = simulateSplitField(next.id, next.currentSeason, split, next.world, player);

      const sim = field.get(next.currentTeamId) ?? {
        major: null,
        points: 0,
        regionals: [],
      };

      next = {
        ...next,
        currentSplits: [
          ...next.currentSplits,
          {
            major: sim.major,
            points: sim.points,
            regionals: sim.regionals,
            split,
          } satisfies CareerSplitRecord,
        ],
        stats: applyStatDelta(next.stats, getSplitFeedback(sim)),
        world: {
          ...next.world,
          splitFields: upsertSplitField(
            next.world.splitFields,
            splitFieldToResult(next.currentSeason, split, field),
          ),
        },
      };
      break;
    }

    case "worlds": {
      const player = fieldPlayer(next, skip);
      const ranking = computeStateRankings(next);

      const qualified = ranking.teams
        .filter((entry) => qualifiesForWorlds(entry.rank, ranking.teams.length))
        .map((entry) => entry.team.id);

      const placements = simulateWorldsField(
        next.id,
        next.currentSeason,
        next.world,
        qualified,
        player,
      );

      const placement = placements.get(next.currentTeamId) ?? "group";
      next = {
        ...next,
        currentWorlds: placement,
        stats: applyStatDelta(next.stats, getWorldsFeedback(placement)),
      };
      break;
    }

    default: {
      assertNever(stage);
    }
  }

  return {
    ...next,
    phase: "stage_result",
    world: tickNpcRatings(next.world, next.id, next.currentSeason, stage),
  } satisfies CareerState;
};

const pendingOfferTeamIds = (transferTeamIds: string[], lastChanceTeamId: string | null) => {
  if (transferTeamIds.length > 0) {
    return transferTeamIds;
  }

  return isNonEmptyString(lastChanceTeamId) ? [lastChanceTeamId] : [];
};

const endSeason = (state: CareerState) => {
  const worlds = state.currentWorlds;

  const record: CareerSeasonRecord = {
    points: computeCircuitPoints(state.currentSplits),
    ratingEnd: state.stats.rating,
    season: state.currentSeason,
    splits: [...state.currentSplits],
    teamId: state.currentTeamId,
    teamName: currentTeamName(state),
    worlds,
  };

  const rankings = computeStateRankings({
    ...state,
    seasonRecords: [...state.seasonRecords, record],
  });

  const offerSeed = hashString(`${state.id}:offer:${state.currentSeason}`);

  const resolution = resolveOffseasonContracts(
    state.currentSeason,
    record.points,
    state.currentTeamId,
    rankings,
    offerSeed,
  );

  return {
    ...state,
    isLastChanceOffer:
      resolution.transferTeamIds.length === 0 && resolution.lastChanceTeamId !== null,
    offseasonDestinyPending: getSeasonsPastPeak(state.currentSeason + 1) > 0,
    pendingOfferTeamIds: pendingOfferTeamIds(
      resolution.transferTeamIds,
      resolution.lastChanceTeamId,
    ),
    phase: "offseason",
    renewalOffered: resolution.renewalOffered,
    seasonRecords: [...state.seasonRecords, record],
    world: {
      ...state.world,
      rankSnapshot: snapshotWorldRanking(rankings),
    },
  } satisfies CareerState;
};

const goToWorldsOrEndSeason = (state: CareerState) => {
  const ranking = computeStateRankings(state);
  const rank = getTeamRank(ranking, state.currentTeamId);

  const qualified =
    state.currentSplits.length >= SPLITS_PER_SEASON &&
    rank !== null &&
    rank !== undefined &&
    qualifiesForWorlds(rank, ranking.teams.length);

  if (qualified) {
    return startStageEvents({ ...state, currentStage: "worlds" });
  }

  return endSeason(state);
};

const advanceToNextSeason = (state: CareerState) =>
  ({
    ...state,
    currentSeason: state.currentSeason + 1,
    currentSplits: [],
    currentStage: "split1",
    currentWorlds: null,
    isLastChanceOffer: false,
    lastEventOutcome: null,
    offseasonDestinyPending: false,
    pendingOfferTeamIds: [],
    phase: "season_intro",
    renewalOffered: false,
    resumePhase: "season_intro",
    stats: applyStatDelta(state.stats, getAgeDecline(state.currentSeason + 1)),
    world: tickNpcRatings(state.world, state.id, state.currentSeason + 1, "season"),
  }) satisfies CareerState;

const finishCareer = (state: CareerState, destiny: CareerDestiny) => {
  if (!state.region || !state.country || !state.role || !state.background) {
    throw new Error("Cannot finish career before onboarding is complete");
  }

  const trophies = deriveTrophies(state.seasonRecords);

  const result: CareerResult = {
    background: state.background,
    completedAt: new Date().toISOString(),
    country: state.country,
    destiny,
    finalForm: state.stats.form,
    finalMorale: state.stats.morale,
    finalRating: state.stats.rating,
    id: state.id,
    nicknameKey: pickCareerNickname({
      destiny,
      role: state.role,
      seasons: state.seasonRecords,
      trophies,
    }),
    playerName: state.playerName || DEFAULT_PLAYER_NAME,
    region: state.region,
    retiredAge: getRetiredAge(state.seasonRecords.length),
    role: state.role,
    seasons: [...state.seasonRecords],
    trophies,
  };

  return {
    finishedResult: result,
    state: {
      ...state,
      phase: "career_end",
      result,
      resumePhase: null,
    },
  } satisfies CareerReduceResult;
};

const reduced = (state: CareerState) => ({ finishedResult: null, state });

const completeOnboarding = (state: CareerState) => {
  const { region, country, role, background } = state;

  if (!region || !country || !role || !background) {
    return reduced(state);
  }

  const stats = getStartingStats(background, role);
  const teamId = pickStartingTeam(region);

  const world = moveUserToTeam(
    state.world,
    teamId,
    null,
    stats.rating,
    hashString(`${state.id}:start`),
  );

  return reduced(
    beginSeason({
      ...state,
      currentTeamId: teamId,
      onboardingStep: "intro",
      resumePhase: null,
      stats,
      world,
    }),
  );
};

const continueFromMenu = (state: CareerState) => {
  if (state.resumePhase && state.resumePhase !== "menu") {
    return reduced({ ...state, phase: state.resumePhase, resumePhase: null });
  }

  if (state.phase === "onboarding") {
    return reduced({ ...state, resumePhase: null });
  }

  return reduced(state);
};

const reduceOnboarding = (state: CareerState, action: OnboardingAction) => {
  switch (action.type) {
    case "START_ONBOARDING": {
      const fresh = createInitialCareerState();

      return reduced({ ...fresh, phase: "onboarding", resumePhase: null });
    }

    case "CONTINUE_FROM_MENU": {
      return continueFromMenu(state);
    }

    case "RETURN_TO_MENU": {
      return reduced({
        ...createInitialCareerState(),
        phase: "menu",
        resumePhase: null,
      });
    }

    case "SET_ONBOARDING_STEP": {
      return reduced({ ...state, onboardingStep: action.step });
    }

    case "SET_PLAYER_NAME": {
      return reduced({ ...state, playerName: action.name.trim() });
    }

    case "SET_REGION": {
      return reduced({
        ...state,
        country: state.region === action.region ? state.country : null,
        region: action.region,
      });
    }

    case "SET_COUNTRY": {
      return reduced({ ...state, country: action.country });
    }

    case "SET_ROLE": {
      return reduced({ ...state, role: action.role });
    }

    case "SET_BACKGROUND": {
      return reduced({ ...state, background: action.background });
    }

    case "COMPLETE_ONBOARDING": {
      return completeOnboarding(state);
    }

    default: {
      return assertNever(action);
    }
  }
};

const resolveEventChoice = (state: CareerState, choiceId: string) => {
  const eventId = state.currentEventId;

  if (!isNonEmptyString(eventId)) {
    return reduced(state);
  }

  const event = getEventById(eventId);
  const choice = event?.choices.find((entry) => entry.id === choiceId);

  if (!choice) {
    return reduced(state);
  }

  const before = state.stats;
  const context = buildEventOutcomeContext(state, choice);
  const resolved = resolveEventOutcome(context);

  const rng = createRng(
    hashString(`${state.id}:mythic:${eventId}:${choiceId}:${state.currentSeason}`),
  );

  const nextStats = applyStatDelta(before, resolved.delta, rng);
  const destiny = choice.destiny ?? {};

  const lastEventOutcome: CareerEventOutcome = {
    choiceId,
    delta: {
      form: nextStats.form - before.form,
      morale: nextStats.morale - before.morale,
      rating: nextStats.rating - before.rating,
    },
    destiny,
    eventId,
  };

  if (resolved.failed) {
    lastEventOutcome.failed = true;
  }

  return reduced({
    ...state,
    destinyLeanings: applyDestinyLeanings(state.destinyLeanings, destiny),
    lastEventOutcome,
    phase: "event_result",
    stats: nextStats,
  });
};

const continueAfterEventOutcome = (state: CareerState) => {
  const outcome = state.lastEventOutcome;
  const event = outcome ? getEventById(outcome.eventId) : undefined;
  const choice = event?.choices.find((entry) => entry.id === outcome?.choiceId);

  let next: CareerState = {
    ...state,
    currentEventId: null,
    eventsResolvedForStage: state.eventsResolvedForStage + 1,
    lastEventOutcome: null,
    pendingSkipMajor: state.pendingSkipMajor || (choice?.skipMajor ?? false),
    pendingSkipRegionals: Math.max(state.pendingSkipRegionals, choice?.skipRegionals ?? 0),
  };

  if (next.eventsResolvedForStage < next.eventsQueuedForStage) {
    next = pickNextEvent(next);
  } else {
    next = runStageSimulation(next, {
      skipMajor: next.pendingSkipMajor,
      skipRegionals: next.pendingSkipRegionals,
    });
    next = { ...next, pendingSkipMajor: false, pendingSkipRegionals: 0 };
  }

  return reduced(next);
};

const continueAfterStageResult = (state: CareerState) => {
  const stage = state.currentStage;

  switch (stage) {
    case "split1": {
      return reduced(startStageEvents({ ...state, currentStage: "split2" }));
    }

    case "split2": {
      return reduced(goToWorldsOrEndSeason(state));
    }

    case "worlds": {
      return reduced(endSeason(state));
    }

    default: {
      return assertNever(stage);
    }
  }
};

const resolveOffseasonDestiny = (state: CareerState, id: string) => {
  if (!isOffseasonDestinyChoiceId(id)) {
    return reduced(state);
  }

  const next = {
    ...state,
    destinyLeanings: applyDestinyLeanings(state.destinyLeanings, OFFSEASON_DESTINY_CHOICES[id]),
    offseasonDestinyPending: false,
  };

  switch (id) {
    case "quit":
    case "streamer": {
      return finishCareer(next, getRecommendedDestiny(next.destinyLeanings));
    }

    case "coach": {
      return reduced(next);
    }

    default: {
      return assertNever(id);
    }
  }
};

const acceptOffer = (state: CareerState, teamId: string) => {
  if (!state.pendingOfferTeamIds.includes(teamId)) {
    return reduced(state);
  }

  const world = moveUserToTeam(
    state.world,
    teamId,
    state.currentTeamId,
    state.stats.rating,
    hashString(`${state.id}:transfer:${state.currentSeason}:${teamId}`),
  );

  return reduced(advanceToNextSeason({ ...state, currentTeamId: teamId, world }));
};

const reduceSeason = (state: CareerState, action: SeasonAction) => {
  switch (action.type) {
    case "START_SEASON": {
      return reduced(beginSeason(state));
    }

    case "RESOLVE_EVENT_CHOICE": {
      return resolveEventChoice(state, action.choiceId);
    }

    case "CONTINUE_AFTER_EVENT_OUTCOME": {
      return continueAfterEventOutcome(state);
    }

    case "CONTINUE_AFTER_STAGE_RESULT": {
      return continueAfterStageResult(state);
    }

    case "RESOLVE_OFFSEASON_DESTINY": {
      return resolveOffseasonDestiny(state, action.choiceId);
    }

    case "ACCEPT_OFFER": {
      return acceptOffer(state, action.teamId);
    }

    case "STAY_WITH_TEAM": {
      return state.renewalOffered ? reduced(advanceToNextSeason(state)) : reduced(state);
    }

    case "RETIRE_CAREER": {
      return finishCareer(state, getRecommendedDestiny(state.destinyLeanings));
    }

    default: {
      return assertNever(action);
    }
  }
};

export const reduceCareerState = (state: CareerState, action: CareerAction) => {
  switch (action.type) {
    case "START_ONBOARDING":
    case "CONTINUE_FROM_MENU":
    case "RETURN_TO_MENU":
    case "SET_ONBOARDING_STEP":
    case "SET_PLAYER_NAME":
    case "SET_REGION":
    case "SET_COUNTRY":
    case "SET_ROLE":
    case "SET_BACKGROUND":
    case "COMPLETE_ONBOARDING": {
      return reduceOnboarding(state, action);
    }

    case "START_SEASON":
    case "RESOLVE_EVENT_CHOICE":
    case "CONTINUE_AFTER_EVENT_OUTCOME":
    case "CONTINUE_AFTER_STAGE_RESULT":
    case "RESOLVE_OFFSEASON_DESTINY":
    case "ACCEPT_OFFER":
    case "STAY_WITH_TEAM":
    case "RETIRE_CAREER": {
      return reduceSeason(state, action);
    }

    default: {
      return assertNever(action);
    }
  }
};

export const canContinueCareer = (state: CareerState) => {
  if (state.resumePhase && state.resumePhase !== "menu" && state.resumePhase !== "career_end") {
    return true;
  }

  if (state.phase !== "onboarding" && state.phase !== "menu") {
    return true;
  }

  return state.onboardingStep !== "intro" || state.playerName.length > 0 || state.region !== null;
};

const isPlayingPhase = (phase: CareerPhase) =>
  phase !== "menu" && phase !== "onboarding" && phase !== "career_end";

export const showCareerStats = (phase: CareerPhase) => isPlayingPhase(phase);
