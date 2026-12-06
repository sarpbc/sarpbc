import type {
  CircuitDetail,
  CircuitEventTeam,
  CircuitInput,
  CircuitStageScaleInput,
  CircuitStandings,
  CircuitSummary,
} from "@sarpbc/types";
import {
  CIRCUIT_DESCRIPTION_MAX_LENGTH,
  CIRCUIT_NAME_MAX_LENGTH,
  CIRCUIT_REGION_MAX_LENGTH,
  MAX_CIRCUIT_QUALIFICATION_SPOTS,
  MAX_CIRCUIT_SEASON,
  MIN_CIRCUIT_SEASON,
  toSlug,
} from "@sarpbc/utils";
import { v4 } from "uuid";
import { isUuid } from "../../common/domain/entity-ref";
import { isRedistributable } from "../../common/domain/data-source";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { assertCircuitSourceUrl, parseCircuitStageSettings } from "../domain/circuit-scale";
import { computeCircuitStandings } from "../domain/circuit-standings";
import type { CircuitStore } from "./ports";

const optionalText = (value: string | null | undefined, max: number, field: string) => {
  const trimmed = value?.trim() ?? "";

  if (trimmed.length > max) {
    throw new InvalidInputError(`A circuit ${field} has at most ${max} characters.`);
  }

  return trimmed || null;
};

const wholeNumber = (value: number, min: number, max: number, message: string) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new InvalidInputError(message);
  }

  return value;
};

const clean = {
  description: (description: string | null | undefined) =>
    optionalText(description, CIRCUIT_DESCRIPTION_MAX_LENGTH, "description"),
  name: (name: string) => {
    const trimmed = name.trim();

    if (!trimmed || trimmed.length > CIRCUIT_NAME_MAX_LENGTH) {
      throw new InvalidInputError(
        `A circuit name has between 1 and ${CIRCUIT_NAME_MAX_LENGTH} characters.`,
      );
    }

    return trimmed;
  },
  qualificationSpots: (spots: number | null | undefined) =>
    spots === null || spots === undefined
      ? null
      : wholeNumber(
          spots,
          1,
          MAX_CIRCUIT_QUALIFICATION_SPOTS,
          `Qualification spots must be a whole number from 1 to ${MAX_CIRCUIT_QUALIFICATION_SPOTS}.`,
        ),
  region: (region: string | null | undefined) =>
    optionalText(region, CIRCUIT_REGION_MAX_LENGTH, "region"),
  season: (season: number) =>
    wholeNumber(
      season,
      MIN_CIRCUIT_SEASON,
      MAX_CIRCUIT_SEASON,
      `A circuit season is a year from ${MIN_CIRCUIT_SEASON} to ${MAX_CIRCUIT_SEASON}.`,
    ),
  sourceUrl: (sourceUrl: string) => {
    const trimmed = sourceUrl.trim();
    assertCircuitSourceUrl(trimmed);

    return trimmed;
  },
};

const keep = <T, R>(value: T | undefined, current: R, parse: (value: T) => R) =>
  value === undefined ? current : parse(value);

const key = (value: string | null) => value?.toLocaleLowerCase("en-US") ?? null;

export class CircuitService {
  constructor(
    private readonly store: CircuitStore,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list() {
    return (await this.store.list()) satisfies CircuitSummary[];
  }

  async detail(idOrSlug: string) {
    const circuit = await this.require(idOrSlug);

    return { ...circuit, stages: await this.store.stages(circuit.id) } satisfies CircuitDetail;
  }

  async standings(idOrSlug: string) {
    const circuit = await this.require(idOrSlug);

    const stageResults = await this.store.stageResults(circuit.id);
    const results = stageResults.filter(({ source }) => isRedistributable(source));

    return {
      ...circuit,
      ...computeCircuitStandings(results, circuit.region, this.clock()),
    } satisfies CircuitStandings;
  }

  async create(input: CircuitInput) {
    const circuit: CircuitSummary = {
      description: clean.description(input.description),
      id: v4(),
      name: clean.name(input.name),
      qualificationSpots: clean.qualificationSpots(input.qualificationSpots),
      region: clean.region(input.region),
      season: clean.season(input.season),
      slug: "",
      sourceUrl: clean.sourceUrl(input.sourceUrl),
    };

    circuit.slug = await this.freeSlug(input.slug ?? circuit.name, circuit.id);

    return await this.save(circuit);
  }

  async update(idOrSlug: string, input: Partial<CircuitInput>) {
    const current = await this.require(idOrSlug);

    const circuit: CircuitSummary = {
      ...current,
      description: keep(input.description, current.description, clean.description),
      name: keep(input.name, current.name, clean.name),
      qualificationSpots: keep(
        input.qualificationSpots,
        current.qualificationSpots,
        clean.qualificationSpots,
      ),
      region: keep(input.region, current.region, clean.region),
      season: keep(input.season, current.season, clean.season),
      sourceUrl: keep(input.sourceUrl, current.sourceUrl, clean.sourceUrl),
    };

    if (input.slug !== undefined) {
      circuit.slug = await this.freeSlug(input.slug, circuit.id);
    }

    return await this.save(circuit);
  }

  async remove(id: string) {
    if (!(await this.store.remove(id))) {
      throw new NotFoundError("Circuit not found");
    }
  }

  async stageTeams(circuitId: string, tournamentId: string) {
    await this.require(circuitId);

    return (await this.requireEventTeams(tournamentId)) satisfies CircuitEventTeam[];
  }

  async requireStageSettings(
    circuitId: string,
    tournamentId: string,
    input: CircuitStageScaleInput,
  ) {
    await this.require(circuitId);
    const teams = await this.requireEventTeams(tournamentId);

    return parseCircuitStageSettings(input, new Set(teams.map(({ team }) => team.id)));
  }

  async setStageScale(circuitId: string, tournamentId: string, input: CircuitStageScaleInput) {
    const settings = await this.requireStageSettings(circuitId, tournamentId, input);
    await this.store.saveStage(circuitId, tournamentId, settings);
  }

  async removeStage(circuitId: string, tournamentId: string) {
    if (!(await this.store.removeStage(circuitId, tournamentId))) {
      throw new NotFoundError("This tournament is not part of the circuit.");
    }
  }

  private async requireEventTeams(tournamentId: string) {
    const teams = await this.store.eventTeams(tournamentId);

    if (teams === null) {
      throw new NotFoundError(`Tournament with id "${tournamentId}" was not found.`);
    }

    return teams satisfies CircuitEventTeam[];
  }

  private async require(idOrSlug: string) {
    const circuit = await this.store.find(idOrSlug);

    if (!circuit) {
      throw new NotFoundError("Circuit not found");
    }

    return circuit satisfies CircuitSummary;
  }

  private async save(circuit: CircuitSummary) {
    const { id, name, season, region } = circuit;
    const twins = await this.store.withSeason(season);

    if (
      twins.some(
        (other) =>
          other.id !== id && key(other.name) === key(name) && key(other.region) === key(region),
      )
    ) {
      throw new ConflictError(
        `A circuit named "${name}" already exists for this season and region.`,
      );
    }

    await this.store.save(circuit);

    return circuit satisfies CircuitSummary;
  }

  private async freeSlug(raw: string, id: string) {
    const slug = toSlug(raw);

    if (!slug || isUuid(slug)) {
      throw new InvalidInputError(
        "Enter a valid slug using letters, numbers, and hyphens (e.g. season-2026).",
      );
    }

    if (await this.store.slugTaken(slug, id)) {
      throw new ConflictError(`A circuit with the slug "${slug}" already exists.`);
    }

    return slug;
  }
}
