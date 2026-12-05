import { Controller, Get, Query } from "@nestjs/common";
import { PlayerService } from "../../application/player.service";
import { TeamService } from "../../application/team.service";
import { TransferService } from "../../application/transfer.service";
import { ListTransfersQueryDto } from "./dto/list-transfers-query.dto";
import type { ListTransfersQueryInput } from "./dto/list-transfers-query.dto";
import { mapTransfer } from "./transfer.mapper";

@Controller("transfers")
export class TransferController {
  constructor(
    private readonly transferService: TransferService,
    private readonly teamService: TeamService,
    private readonly playerService: PlayerService,
  ) {}

  @Get()
  async find(@Query({ schema: ListTransfersQueryDto }) query: ListTransfersQueryInput) {
    const [team, player] = await Promise.all([
      query.team !== undefined && query.team !== ""
        ? this.teamService.findBySlug(query.team)
        : null,
      query.player !== undefined && query.player !== ""
        ? this.playerService.findBySlug(query.player)
        : null,
    ]);

    if (
      (query.team !== undefined && query.team !== "" && !team) ||
      (query.player !== undefined && query.player !== "" && !player)
    ) {
      return { count: 0, transfers: [] };
    }

    const [transfers, count] = await this.transferService.findAndCount({
      from: query.from !== undefined && query.from !== "" ? new Date(query.from) : undefined,
      limit: query.limit,
      offset: query.offset,
      playerId: player?.id,
      roles: query.roles,
      teamId: team?.id,
      to: query.to !== undefined && query.to !== "" ? new Date(query.to) : undefined,
      type: query.type,
    });

    return { count, transfers: transfers.map(mapTransfer) };
  }
}
