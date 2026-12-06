import { TournamentDto } from "../dto/tournament.dto";
import { toUpsertLeagueCommand } from "./pandascore-league.mapper";
import { toUpsertPlayerCommand } from "./pandascore-player.mapper";
import { toUpsertSerieCommand } from "./pandascore-serie.mapper";
import { toUpsertTeamCommand } from "./pandascore-team.mapper";

export const toUpsertTournamentCommand = (dto: TournamentDto) => ({
  beginAt: dto.begin_at === undefined ? undefined : new Date(dto.begin_at),
  country: dto.country,
  endAt: dto.end_at === undefined ? undefined : new Date(dto.end_at),
  expectedRoster: dto.expected_roster.map((roster) => ({
    players: roster.players.map(toUpsertPlayerCommand),
    team: toUpsertTeamCommand(roster.team),
  })),
  hasBracket: dto.has_bracket,
  league: dto.league ? toUpsertLeagueCommand(dto.league) : undefined,
  name: dto.name,
  pandascoreId: dto.id,
  prizepool:
    dto.prizepool === null || dto.prizepool === undefined ? undefined : String(dto.prizepool),
  serie: dto.serie ? toUpsertSerieCommand(dto.serie) : undefined,
  tier: dto.tier,
  type: dto.type,
  winnerPandascoreTeamId: dto.winner_id,
  winnerType: dto.winner_type,
});
