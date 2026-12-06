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
  Put,
  Query,
} from "@nestjs/common";
import { TeamService } from "../../application/team.service";
import { TeamAliasService } from "../../application/team-alias.service";
import { ContractService } from "../../application/contract.service";
import { SyncPandascoreTeamsUseCase } from "../../application/sync-pandascore-teams.use-case";
import { TournamentPrizeService } from "../../../tournament/application/tournament-prize.service";
import type { TournamentQueries } from "../../../tournament/application/ports";
import { TOURNAMENT_QUERIES } from "../../../tournament/infrastructure/competition-queries.tokens";
import { CreateTeamDto } from "./dto/create-team.dto";
import type { CreateTeamInput } from "./dto/create-team.dto";
import { UpdateTeamDto } from "./dto/update-team.dto";
import type { UpdateTeamInput } from "./dto/update-team.dto";
import { TeamAliasDto } from "./dto/team-alias.dto";
import type { TeamAliasInput } from "./dto/team-alias.dto";
import { CreateTeamContractDto } from "./dto/create-contract.dto";
import type { CreateTeamContractInput } from "./dto/create-contract.dto";
import { UpdateTeamContractDto } from "./dto/update-contract.dto";
import type { UpdateTeamContractInput } from "./dto/update-contract.dto";
import { ListDirectoryQueryDto } from "../../../common/infrastructure/http/dto/list-directory-query.dto";
import type { ListDirectoryQueryInput } from "../../../common/infrastructure/http/dto/list-directory-query.dto";
import { mapTeam, mapTeamAlias } from "./player.mapper";
import { mapTournament } from "../../../tournament/infrastructure/http/tournament.mapper";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("team")
export class TeamController {
  constructor(
    private readonly teamService: TeamService,
    private readonly teamAliasService: TeamAliasService,
    private readonly contractService: ContractService,
    @Inject(TOURNAMENT_QUERIES) private readonly tournaments: TournamentQueries,
    private readonly tournamentPrizeService: TournamentPrizeService,
    private readonly syncPandascoreTeams: SyncPandascoreTeamsUseCase,
  ) {}

  @Get()
  async find(@Query({ schema: ListDirectoryQueryDto }) query: ListDirectoryQueryInput) {
    const [teams, count] = await this.teamService.findAndCount(query);

    return { count, teams: teams.map((team) => mapTeam(team)) };
  }

  @StaffOnly("teams.manage")
  @Post()
  async create(@Body({ schema: CreateTeamDto }) dto: CreateTeamInput) {
    return { team: mapTeam(await this.teamService.create(dto)) };
  }

  @Get("slug/:slug")
  async findBySlug(@Param("slug") slug: string) {
    const team = await this.teamService.findBySlug(slug);

    return { team: team ? mapTeam(team) : null };
  }

  @StaffOnly("teams.manage")
  @Post("sync")
  async syncPandaScoreTeams() {
    await this.syncPandascoreTeams.sync();

    return { success: true };
  }

  @Get(":id/trophies")
  async getTrophies(@Param("id", ParseUUIDPipe) id: string) {
    const trophies = await this.tournaments.getTournamentsWonByTeam(await this.teamId(id));

    return { trophies: trophies.map((tournament) => mapTournament(tournament)) };
  }

  @Get(":id/earnings")
  async getEarnings(@Param("id", ParseUUIDPipe) id: string) {
    return {
      earnings: await this.tournamentPrizeService.teamEarnings(await this.teamId(id), {
        redistributableOnly: false,
      }),
    };
  }

  @Get(":id/tournaments")
  async getTournaments(@Param("id", ParseUUIDPipe) id: string) {
    const tournaments = await this.tournaments.getTournamentsByTeam(await this.teamId(id));

    return { tournaments: tournaments.map((tournament) => mapTournament(tournament)) };
  }

  @Get(":id/former-players")
  async getFormerPlayers(@Param("id") id: string) {
    return { contracts: await this.contractService.getFormerPlayersByTeam(await this.teamId(id)) };
  }

  @Get(":id/contract")
  async getContracts(@Param("id") id: string) {
    return { contracts: await this.contractService.getContractsByTeam(await this.teamId(id)) };
  }

  @StaffOnly("teams.manage")
  @Post(":id/contract")
  async createContract(
    @Param("id") id: string,
    @Body({ schema: CreateTeamContractDto }) dto: CreateTeamContractInput,
  ) {
    return { contract: await this.contractService.createForTeam(id, dto) };
  }

  @StaffOnly("teams.manage")
  @Patch(":id/contract/:contractId")
  async updateContract(
    @Param("id") id: string,
    @Param("contractId") contractId: string,
    @Body({ schema: UpdateTeamContractDto }) dto: UpdateTeamContractInput,
  ) {
    return { contract: await this.contractService.updateForTeam(id, contractId, dto) };
  }

  @StaffOnly("teams.manage")
  @Delete(":id/contract/:contractId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteContract(@Param("id") id: string, @Param("contractId") contractId: string) {
    await this.contractService.deleteForTeam(id, contractId);
  }

  @StaffOnly("teams.manage")
  @Post(":id/aliases")
  async addAlias(
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: TeamAliasDto }) dto: TeamAliasInput,
  ) {
    return { alias: mapTeamAlias(await this.teamAliasService.add(id, dto)) };
  }

  @StaffOnly("teams.manage")
  @Put(":id/aliases/:aliasId")
  async updateAlias(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("aliasId", ParseUUIDPipe) aliasId: string,
    @Body({ schema: TeamAliasDto }) dto: TeamAliasInput,
  ) {
    return { alias: mapTeamAlias(await this.teamAliasService.update(id, aliasId, dto)) };
  }

  @StaffOnly("teams.manage")
  @Delete(":id/aliases/:aliasId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAlias(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("aliasId", ParseUUIDPipe) aliasId: string,
  ) {
    await this.teamAliasService.delete(id, aliasId);
  }

  @Get(":id")
  async findOne(@Param("id", ParseUUIDPipe) id: string) {
    const team = await this.teamService.findById(id);

    return { team: team ? mapTeam(team) : null };
  }

  @StaffOnly("teams.manage")
  @Patch(":id")
  async update(@Param("id") id: string, @Body({ schema: UpdateTeamDto }) dto: UpdateTeamInput) {
    return { team: mapTeam(await this.teamService.update(id, dto)) };
  }

  @StaffOnly("teams.manage")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id") id: string) {
    await this.teamService.delete(id);
  }

  private async teamId(id: string) {
    const team = await this.teamService.findById(id);

    if (!team) {
      throw new NotFoundException(`Team with id "${id}" not found`);
    }

    return team.id;
  }
}
