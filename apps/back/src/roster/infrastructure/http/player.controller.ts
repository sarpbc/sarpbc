import type { PlayerStandIn } from "@sarpbc/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { PlayerService } from "../../application/player.service";
import { ContractService } from "../../application/contract.service";
import { CreatePlayerDto } from "./dto/create-player.dto";
import type { CreatePlayerInput } from "./dto/create-player.dto";
import { UpdatePlayerDto } from "./dto/update-player.dto";
import type { UpdatePlayerInput } from "./dto/update-player.dto";
import { CreateContractDto } from "./dto/create-contract.dto";
import type { CreateContractInput } from "./dto/create-contract.dto";
import { UpdateContractDto } from "./dto/update-contract.dto";
import type { UpdateContractInput } from "./dto/update-contract.dto";
import { AddPlayerPhotoDto } from "./dto/add-player-photo.dto";
import type { AddPlayerPhotoInput } from "./dto/add-player-photo.dto";
import { ListDirectoryQueryDto } from "../../../common/infrastructure/http/dto/list-directory-query.dto";
import type { ListDirectoryQueryInput } from "../../../common/infrastructure/http/dto/list-directory-query.dto";
import { mapPlayer } from "./player.mapper";
import { mapProfileMatchListItem } from "../../../tournament/infrastructure/http/match-list.mapper";
import { mapTournament } from "../../../tournament/infrastructure/http/tournament.mapper";
import { MatchService } from "../../../tournament/application/match/match.service";
import {
  MatchLineupService,
  lineupSource,
} from "../../../tournament/application/match/match-lineup.service";
import { isRedistributable } from "../../../common/domain/data-source";
import { PlayerAwardService } from "../../../tournament/application/player-award.service";
import { SeasonService } from "../../../season/application/season.service";
import { TournamentPrizeService } from "../../../tournament/application/tournament-prize.service";
import type { TournamentQueries } from "../../../tournament/application/ports";
import { TOURNAMENT_QUERIES } from "../../../tournament/infrastructure/competition-queries.tokens";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("player")
export class PlayerController {
  constructor(
    private readonly playerService: PlayerService,
    private readonly contractService: ContractService,
    private readonly matchService: MatchService,
    @Inject(TOURNAMENT_QUERIES) private readonly tournaments: TournamentQueries,
    private readonly playerAwardService: PlayerAwardService,
    private readonly seasonService: SeasonService,
    private readonly tournamentPrizeService: TournamentPrizeService,
    private readonly lineupService: MatchLineupService,
  ) {}

  @Get()
  async find(@Query({ schema: ListDirectoryQueryDto }) query: ListDirectoryQueryInput) {
    const [players, count] = await this.playerService.findAndCount(query);

    return { count, players: players.map((player) => mapPlayer(player)) };
  }

  @StaffOnly("players.manage")
  @Post()
  async create(@Body({ schema: CreatePlayerDto }) dto: CreatePlayerInput) {
    return { player: mapPlayer(await this.playerService.create(dto)) };
  }

  @Get("slug/:slug")
  async findBySlug(@Param("slug") slug: string) {
    const player = await this.playerService.findBySlug(slug);

    return { player: player ? mapPlayer(player, { includePhotos: true }) : null };
  }

  @Get(":id")
  async findOne(@Param("id", ParseUUIDPipe) id: string) {
    const player = await this.playerService.findById(id);

    return { player: player ? mapPlayer(player) : null };
  }

  @StaffOnly("players.manage")
  @Patch(":id")
  async update(@Param("id") id: string, @Body({ schema: UpdatePlayerDto }) dto: UpdatePlayerInput) {
    return { player: mapPlayer(await this.playerService.update(id, dto)) };
  }

  @StaffOnly("players.manage")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id") id: string) {
    await this.playerService.delete(id);
  }

  @Get(":id/contract")
  async getContracts(@Param("id") id: string) {
    return { contracts: await this.contractService.getContractsByPlayer(await this.playerId(id)) };
  }

  @StaffOnly("players.manage")
  @Post(":id/contract")
  async createContract(
    @Param("id") id: string,
    @Body({ schema: CreateContractDto }) dto: CreateContractInput,
  ) {
    return { contract: await this.contractService.create(id, dto) };
  }

  @StaffOnly("players.manage")
  @Patch(":id/contract/:contractId")
  async updateContract(
    @Param("id") id: string,
    @Param("contractId") contractId: string,
    @Body({ schema: UpdateContractDto }) dto: UpdateContractInput,
  ) {
    return { contract: await this.contractService.update(id, contractId, dto) };
  }

  @StaffOnly("players.manage")
  @Delete(":id/contract/:contractId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteContract(@Param("id") id: string, @Param("contractId") contractId: string) {
    await this.contractService.delete(id, contractId);
  }

  @Get(":id/old-teams")
  async getOldTeams(@Param("id") id: string) {
    return { contracts: await this.contractService.getOldTeamsByPlayer(await this.playerId(id)) };
  }

  @Get(":id/trophies")
  async getTrophies(@Param("id", ParseUUIDPipe) id: string) {
    const trophies = await this.tournaments.getTournamentsWonByPlayer(await this.playerId(id));

    return { trophies: trophies.map((tournament) => mapTournament(tournament)) };
  }

  @Get(":id/awards")
  async getAwards(@Param("id", ParseUUIDPipe) id: string) {
    const playerId = await this.playerId(id);

    const [awards, seasonAwards] = await Promise.all([
      this.playerAwardService.findByPlayerId(playerId),
      this.seasonService.awardsOfPlayer(playerId),
    ]);

    return { awards, seasonAwards };
  }

  @Get(":id/earnings")
  async getEarnings(@Param("id", ParseUUIDPipe) id: string) {
    return {
      earnings: await this.tournamentPrizeService.playerEarnings(await this.playerId(id), {
        redistributableOnly: false,
      }),
    };
  }

  @Get(":id/stand-ins")
  async getStandIns(@Param("id", ParseUUIDPipe) id: string) {
    const standIns = await this.lineupService.standIns(await this.playerId(id));

    return {
      standIns: standIns.map(({ participantId, match }) => ({
        match: mapProfileMatchListItem(match),
        participantId,
        startgg: !isRedistributable(lineupSource(match)),
      })),
    } satisfies { standIns: PlayerStandIn[] };
  }

  @Get(":id/tournaments")
  async getTournaments(@Param("id", ParseUUIDPipe) id: string) {
    const tournaments = await this.tournaments.getTournamentsByPlayer(await this.playerId(id));

    return { tournaments: tournaments.map((tournament) => mapTournament(tournament)) };
  }

  @Get(":id/staff-tournaments")
  async getStaffTournaments(@Param("id", ParseUUIDPipe) id: string) {
    const contracts = await this.contractService.getStaffContractsByPlayer(await this.playerId(id));

    const tournaments = await this.tournaments.getTournamentsByTeamTenures(
      contracts.map(({ startDate, endDate, team }) => ({
        from: startDate,
        teamId: team.id,
        to: endDate,
      })),
    );

    return { tournaments: tournaments.map((tournament) => mapTournament(tournament)) };
  }

  @Get(":id/matches")
  async getMatches(@Param("id") id: string) {
    const matches = await this.matchService.getMatchesByPlayer(await this.playerId(id));

    return { matches: matches.map(mapProfileMatchListItem) };
  }

  @Get(":id/photo")
  async getPhotos(@Param("id") id: string) {
    return { photos: await this.playerService.getPhotos(id) };
  }

  @StaffOnly("players.manage")
  @Post(":id/photo")
  async addPhoto(
    @Param("id") id: string,
    @Body({ schema: AddPlayerPhotoDto }) dto: AddPlayerPhotoInput,
  ) {
    return { photo: await this.playerService.addPhoto(id, dto.url) };
  }

  @StaffOnly("players.manage")
  @Delete(":id/photo/:photoId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePhoto(@Param("id") id: string, @Param("photoId") photoId: string) {
    await this.playerService.deletePhoto(id, photoId);
  }

  @StaffOnly("players.manage")
  @Patch(":id/photo/:photoId/set-profile")
  async setProfilePhoto(@Param("id") id: string, @Param("photoId") photoId: string) {
    return { player: mapPlayer(await this.playerService.setProfilePhoto(id, photoId)) };
  }

  private async playerId(id: string) {
    const player = await this.playerService.findById(id);

    if (!player) {
      throw new NotFoundException(`Player with id "${id}" not found`);
    }

    return player.id;
  }
}
