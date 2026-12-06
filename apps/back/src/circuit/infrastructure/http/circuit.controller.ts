import type {
  CircuitDetail,
  CircuitEventTeam,
  CircuitStandings,
  CircuitSummary,
} from "@sarpbc/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { CircuitService } from "../../application/circuit.service";
import { CreateCircuitDto, SetCircuitStageDto, UpdateCircuitDto } from "./dto/circuit.dto";
import type {
  CreateCircuitInput,
  SetCircuitStageInput,
  UpdateCircuitInput,
} from "./dto/circuit.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("circuits")
export class CircuitController {
  constructor(private readonly circuits: CircuitService) {}

  @Get()
  @Header("Cache-Control", "public, max-age=60")
  async list() {
    return { circuits: await this.circuits.list() } satisfies { circuits: CircuitSummary[] };
  }

  @Get(":ref/standings")
  @Header("Cache-Control", "public, max-age=60")
  async standings(@Param("ref") ref: string) {
    return (await this.circuits.standings(ref)) satisfies CircuitStandings;
  }

  @StaffOnly("tournaments.manage")
  @Get(":ref")
  async detail(@Param("ref") ref: string) {
    return (await this.circuits.detail(ref)) satisfies CircuitDetail;
  }

  @StaffOnly("tournaments.manage")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body({ schema: CreateCircuitDto }) dto: CreateCircuitInput) {
    return (await this.circuits.create(dto)) satisfies CircuitSummary;
  }

  @StaffOnly("tournaments.manage")
  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: UpdateCircuitDto }) dto: UpdateCircuitInput,
  ) {
    return (await this.circuits.update(id, dto)) satisfies CircuitSummary;
  }

  @StaffOnly("tournaments.manage")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    await this.circuits.remove(id);
  }

  @StaffOnly("tournaments.manage")
  @Put(":id/stages/:tournamentId")
  async setStage(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("tournamentId", ParseUUIDPipe) tournamentId: string,
    @Body({ schema: SetCircuitStageDto }) dto: SetCircuitStageInput,
  ) {
    await this.circuits.setStageScale(id, tournamentId, dto);

    return (await this.circuits.detail(id)) satisfies CircuitDetail;
  }

  @StaffOnly("tournaments.manage")
  @Get(":id/stages/:tournamentId/teams")
  async stageTeams(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("tournamentId", ParseUUIDPipe) tournamentId: string,
  ) {
    return { teams: await this.circuits.stageTeams(id, tournamentId) } satisfies {
      teams: CircuitEventTeam[];
    };
  }

  @StaffOnly("tournaments.manage")
  @Delete(":id/stages/:tournamentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeStage(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("tournamentId", ParseUUIDPipe) tournamentId: string,
  ) {
    await this.circuits.removeStage(id, tournamentId);
  }
}
