import { CurrentPlayerDto } from "../dto/incident.dto";
import { PlayerDto } from "../dto/tournament.dto";
import { toUpsertTeamCommand } from "./pandascore-team.mapper";

export const toUpsertPlayerCommand = (dto: PlayerDto) => ({
  birthday: dto.birthday === undefined ? undefined : new Date(dto.birthday),
  firstName: dto.first_name,
  imageUrl: dto.image_url,
  lastName: dto.last_name,
  name: dto.name,
  nationality: dto.nationality,
  pandascoreId: dto.id,
  role: dto.role,
  slug: dto.slug,
});

export const toImportedPlayer = (dto: CurrentPlayerDto) => ({
  currentTeam: dto.current_team ? toUpsertTeamCommand(dto.current_team) : null,
  player: toUpsertPlayerCommand(dto),
});
