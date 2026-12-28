import { isPlayerSlug, toSlug } from "@sarpbc/utils";
import { mapSequentially } from "../../common/application/sequentially";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { parseDataSourceUrl } from "../../common/domain/data-source";
import { recordCorrection } from "../../common/domain/staff-fields";
import type { PlayerStaffField } from "../domain/player";
import { CreatePlayerInput, JoinTeamInput, LeaveTeamInput, UpdatePlayerInput } from "./inputs";
import { Contract } from "../domain/contract";
import { Player } from "../domain/player";
import { PlayerPhoto } from "../domain/player-photo";
import type {
  ContractWriter,
  DirectorySearchProps,
  PhotoQueries,
  PhotoWriter,
  PlayerQueries,
  RosterTransaction,
} from "./ports";
import { assignDefined } from "./assign-defined";
import { requireTeam } from "./require-team";

const openContracts = async (contracts: ContractWriter, playerId: string) => {
  const career = await contracts.findByPlayer(playerId);

  return career.filter((contract) => contract.endDate === null);
};

const requirePlayer = async (players: Pick<PlayerQueries, "findById">, id: string) => {
  const player = await players.findById(id);

  if (!player) {
    throw new NotFoundError(`Player with id "${id}" not found`);
  }

  return player;
};

const requireUnmerged = async (players: Pick<PlayerQueries, "findById">, id: string) => {
  const player = await requirePlayer(players, id);

  if (player.mergedIntoId !== null) {
    throw new InvalidInputError(
      `${player.name} was merged into player "${player.mergedIntoId}"; edit that player instead`,
    );
  }

  return player;
};

const requirePhoto = async (photos: PhotoWriter, playerId: string, photoId: string) => {
  const photo = await photos.findById(photoId);

  if (!photo || photo.player.id !== playerId) {
    throw new NotFoundError(`Photo with id "${photoId}" not found`);
  }

  return photo;
};

const savePhoto = async (photos: PhotoWriter, player: Player, url: string) => {
  const photo = Object.assign(new PlayerPhoto(), { player, url });
  await photos.save(photo);

  return photo;
};

const replaceProfilePhoto = async (photos: PhotoWriter, player: Player, url: string) => {
  const archived = player.replaceProfilePhoto(url);

  if (archived !== null) {
    await savePhoto(photos, player, archived);
  }
};

const birthdayOf = (value: string) => (value === "" ? null : new Date(value));

const PLAYER_SLUG_MESSAGE =
  "A player slug is lowercase letters, digits and single hyphens, at most 120 characters.";

const requireAvailableSlug = async (
  players: Pick<PlayerQueries, "findBySlug">,
  playerId: string,
  slug: string,
) => {
  if (!isPlayerSlug(slug)) {
    throw new InvalidInputError(PLAYER_SLUG_MESSAGE);
  }

  const taken = await players.findBySlug(slug);

  if (taken !== null && taken.id !== playerId) {
    throw new ConflictError(`A player with slug "${slug}" already exists`);
  }
};

export class PlayerService {
  constructor(
    private readonly players: PlayerQueries,
    private readonly photos: PhotoQueries,
    private readonly transaction: RosterTransaction,
  ) {}

  async find(options: Partial<DirectorySearchProps>) {
    return await this.players.search(options);
  }

  async findAndCount(options: Partial<DirectorySearchProps>) {
    return await this.players.searchAndCount(options);
  }

  async findById(id: string) {
    return await this.resolveMerged(await this.players.findById(id));
  }

  async findBySlug(slug: string) {
    return await this.resolveMerged(await this.players.findBySlug(slug));
  }

  private async resolveMerged(player: Player | null) {
    return player === null || player.mergedIntoId === null
      ? player
      : await this.players.findById(player.mergedIntoId);
  }

  async create(dto: CreatePlayerInput) {
    return await this.transaction.run(async ({ players, teams }) => {
      const player = Object.assign(new Player(), {
        birthday: birthdayOf(dto.birthday ?? ""),
        firstName: dto.firstName ?? null,
        imageUrl: dto.imageUrl ?? null,
        lastName: dto.lastName ?? null,
        name: dto.name,
        nationality: dto.nationality ?? null,
        slug: dto.slug ?? (toSlug(dto.name) || "player"),
        sourceUrl: parseDataSourceUrl(dto.sourceUrl ?? null),
      });

      assignDefined(player, { source: dto.source, status: dto.status });

      if (await players.findBySlug(player.slug)) {
        throw new ConflictError(`A player with slug "${player.slug}" already exists`);
      }

      if (dto.teamId !== undefined && dto.teamId !== "") {
        player.team = await requireTeam(teams, dto.teamId);
      }

      await players.save(player);

      return player;
    });
  }

  async assertSlugAvailable(playerId: string, slug: string) {
    await requireAvailableSlug(this.players, playerId, slug);
  }

  async update(id: string, dto: UpdatePlayerInput) {
    return await this.transaction.run(async ({ players, photos, teams }) => {
      const player = await requireUnmerged(players, id);
      const birthday = dto.birthday === undefined ? undefined : birthdayOf(dto.birthday);
      const slug = dto.slug === undefined ? undefined : dto.slug.trim();

      if (slug !== undefined && slug !== player.slug) {
        await requireAvailableSlug(players, player.id, slug);
      }

      if (player.pandascoreId !== null) {
        recordCorrection<PlayerStaffField>(
          player,
          [
            ["name", player.name, dto.name],
            ["firstName", player.firstName, dto.firstName],
            ["lastName", player.lastName, dto.lastName],
            ["birthday", player.birthday, birthday],
            ["nationality", player.nationality, dto.nationality],
          ],
          dto.sourceUrl,
        );
      }

      assignDefined(player, {
        birthday,
        firstName: dto.firstName,
        lastName: dto.lastName,
        name: dto.name,
        nationality: dto.nationality,
        slug,
        status: dto.status,
      });

      if (dto.imageUrl !== undefined) {
        await replaceProfilePhoto(photos, player, dto.imageUrl);
      }

      if (dto.teamId !== undefined) {
        player.team = dto.teamId === null ? null : await requireTeam(teams, dto.teamId);
      }

      if (dto.sourceUrl !== undefined) {
        player.sourceUrl = parseDataSourceUrl(dto.sourceUrl);
      }

      await players.save(player);

      return player;
    });
  }

  async joinTeam(playerId: string, input: JoinTeamInput) {
    return await this.transaction.run(async ({ players, teams, contracts }) => {
      const player = await requireUnmerged(players, playerId);
      const team = await teams.findById(input.teamId);

      if (!team) {
        throw new NotFoundError(`Team with id "${input.teamId}" not found`);
      }

      if (!team.active) {
        throw new InvalidInputError(`Team "${team.name}" is inactive`);
      }

      const effectiveDate = new Date(input.effectiveDate);
      const role = input.role ?? "active";
      const open = await openContracts(contracts, playerId);

      if (open.some((contract) => contract.team.id === team.id && contract.role === role)) {
        throw new ConflictError(
          `${player.name} already has an open contract with ${team.name} in this role`,
        );
      }

      await mapSequentially(open, async (contract) => {
        contract.close(effectiveDate, input.sourceUrl);
        await contracts.save(contract);
      });

      await contracts.save(
        Object.assign(new Contract(), {
          joinSourceUrl: input.sourceUrl,
          player,
          role,
          startDate: effectiveDate,
          team,
        }),
      );

      player.team = team;
      player.status = "active";
      await players.save(player);

      return player;
    });
  }

  async leaveTeam(playerId: string, input: LeaveTeamInput) {
    return await this.transaction.run(async ({ players, contracts }) => {
      const player = await requireUnmerged(players, playerId);

      const open = await openContracts(contracts, playerId);
      const closed = open.filter((contract) => contract.team.id === input.teamId);

      // WARNING: players imported from PandaScore have a current team but no contract row.
      if (closed.length === 0 && player.team?.id !== input.teamId) {
        throw new InvalidInputError(`${player.name} is not on team "${input.teamId}"`);
      }

      await mapSequentially(closed, async (contract) => {
        contract.close(new Date(input.effectiveDate), input.sourceUrl);
        await contracts.save(contract);
      });

      if (player.team?.id === input.teamId) {
        player.team = null;
        player.status = input.status;
      }

      await players.save(player);

      return player;
    });
  }

  async delete(id: string) {
    await this.transaction.run(async ({ players, photos, contracts }) => {
      const player = await requirePlayer(players, id);
      await mapSequentially(await contracts.findByPlayer(id), async (contract) => {
        await contracts.delete(contract);
      });
      await mapSequentially(await photos.findByPlayer(id), async (photo) => {
        await photos.delete(photo);
      });
      await players.delete(player);
    });
  }

  async nationalities() {
    return await this.players.nationalities();
  }

  async findByNationality(code: string) {
    return await this.players.findByNationality(code);
  }

  async bornOnDay(month: number, day: number) {
    return await this.players.bornOnDay(month, day);
  }

  async getRandomPlayer() {
    return await this.players.getRandomPlayer();
  }

  async getPhotos(playerId: string) {
    await requirePlayer(this.players, playerId);

    return await this.photos.findByPlayer(playerId);
  }

  async addPhoto(playerId: string, url: string) {
    return await this.transaction.run(
      async ({ players, photos }) =>
        await savePhoto(photos, await requirePlayer(players, playerId), url),
    );
  }

  async deletePhoto(playerId: string, photoId: string) {
    await this.transaction.run(async ({ photos }) => {
      await photos.delete(await requirePhoto(photos, playerId, photoId));
    });
  }

  async setProfilePhoto(playerId: string, photoId: string) {
    return await this.transaction.run(async ({ players, photos }) => {
      const player = await requirePlayer(players, playerId);
      const photo = await requirePhoto(photos, playerId, photoId);
      await replaceProfilePhoto(photos, player, photo.url);
      await photos.delete(photo);
      await players.save(player);

      return player;
    });
  }
}
