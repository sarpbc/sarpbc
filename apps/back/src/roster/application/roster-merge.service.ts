import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { Player } from "../domain/player";
import type { Team } from "../domain/team";
import type { RosterMergeTransaction } from "./ports";

export interface RosterMerge<T> {
  kept: T;
  merged: T;
}

const isLinked = (pandascoreId: number | null): pandascoreId is number =>
  pandascoreId !== null && pandascoreId !== 0;

const requirePair = async <T extends Player | Team>(
  kind: "player" | "team",
  find: (id: string) => Promise<T | null>,
  keptId: string,
  duplicateId: string,
) => {
  const load = async (id: string) => {
    const found = await find(id);

    if (!found) {
      throw new NotFoundError(`${kind === "player" ? "Player" : "Team"} with id "${id}" not found`);
    }

    return found;
  };

  const kept = await load(keptId);
  const merged = await load(duplicateId);

  if (kept.mergedIntoId !== null) {
    throw new InvalidInputError(
      `${kept.name} was already merged into ${kind} "${kept.mergedIntoId}"; keep that ${kind} instead`,
    );
  }

  if (merged.mergedIntoId !== null) {
    throw new ConflictError(
      `${merged.name} was already merged into ${kind} "${merged.mergedIntoId}"`,
    );
  }

  if (
    isLinked(kept.pandascoreId) &&
    isLinked(merged.pandascoreId) &&
    kept.pandascoreId !== merged.pandascoreId
  ) {
    throw new ConflictError(
      `${kept.name} and ${merged.name} are distinct PandaScore ${kind}s (${kept.pandascoreId}, ${merged.pandascoreId})`,
    );
  }

  return { kept, merged } satisfies RosterMerge<T>;
};

const redirect = <T extends Player | Team>({ kept, merged }: RosterMerge<T>) => {
  if (!isLinked(kept.pandascoreId) && isLinked(merged.pandascoreId)) {
    kept.linkPandascore(merged.pandascoreId);
  }

  merged.pandascoreId = null;
  merged.mergedIntoId = kept.id;
};

export class RosterMergeService {
  constructor(private readonly transaction: RosterMergeTransaction) {}

  async mergePlayers(keptId: string, duplicateId: string) {
    if (keptId === duplicateId) {
      throw new InvalidInputError("Choose two different players");
    }

    return await this.transaction.run(async ({ players, references }) => {
      const { kept, merged } = await requirePair(
        "player",
        async (id) => await players.findById(id),
        keptId,
        duplicateId,
      );

      if (kept.team && merged.team && kept.team.id !== merged.team.id) {
        throw new InvalidInputError(
          `${kept.name} plays for ${kept.team.name} and ${merged.name} for ${merged.team.name}; close one roster first`,
        );
      }

      await references.movePlayer(merged.id, kept.id);
      redirect({ kept, merged });

      if (!kept.team && merged.team) {
        kept.team = merged.team;
        kept.status = merged.status;
      }

      kept.nationality ??= merged.nationality;
      kept.firstName ??= merged.firstName;
      kept.lastName ??= merged.lastName;
      kept.birthday ??= merged.birthday;
      kept.imageUrl ??= merged.imageUrl;
      merged.team = null;
      await players.save(merged);
      await players.save(kept);

      return { kept, merged };
    });
  }

  async mergeTeams(keptId: string, duplicateId: string) {
    if (keptId === duplicateId) {
      throw new InvalidInputError("Choose two different teams");
    }

    return await this.transaction.run(async ({ teams, references }) => {
      const { kept, merged } = await requirePair(
        "team",
        async (id) => await teams.findById(id),
        keptId,
        duplicateId,
      );

      const matchups = await references.matchesBetween(kept.id, merged.id);

      if (matchups.length > 0) {
        throw new ConflictError(
          `${kept.name} and ${merged.name} played each other (${matchups.map(({ id, name }) => `${name} ${id}`).join(", ")}), so they cannot be one team. Correct or delete these matches before merging.`,
        );
      }

      const transfer = await references.foldSharedStages(merged.id, kept.id);
      await references.moveTeam(merged.id, kept.id);
      redirect({ kept, merged });
      kept.location ??= merged.location;
      kept.imageUrl ??= merged.imageUrl;
      kept.darkModeImageUrl ??= merged.darkModeImageUrl;
      kept.logoLightUrl ??= merged.logoLightUrl;
      kept.logoDarkUrl ??= merged.logoDarkUrl;
      kept.active ||= merged.active;
      kept.national ||= merged.national;
      merged.active = false;
      await teams.save(merged);
      await teams.save(kept);

      return { kept, merged, transfer };
    });
  }
}
