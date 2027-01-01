import { Controller, Get, Query } from "@nestjs/common";
import { PlayerService } from "../../application/player.service";
import { TeamService } from "../../application/team.service";
import { TransferService } from "../../application/transfer.service";
import { CachedTransfersRead } from "../cache/cached-transfers.read";
import type { TransferPage } from "../cache/cached-transfers.read";
import { ListTransfersQueryDto } from "./dto/list-transfers-query.dto";
import type { ListTransfersQueryInput } from "./dto/list-transfers-query.dto";
import { mapTransfer } from "./transfer.mapper";

@Controller("transfers")
export class TransferController {
  constructor(
    private readonly transferService: TransferService,
    private readonly teamService: TeamService,
    private readonly playerService: PlayerService,
    private readonly cached: CachedTransfersRead,
  ) {}

  @Get()
  async find(@Query({ schema: ListTransfersQueryDto }) query: ListTransfersQueryInput) {
    return await this.cached.page(query, async () => await this.search(query));
  }

  private async search(query: ListTransfersQueryInput) {
    const [team, player] = await Promise.all([
      query.team === undefined ? undefined : this.teamService.findBySlug(query.team),
      query.player === undefined ? undefined : this.playerService.findBySlug(query.player),
    ]);

    if (team === null || player === null) {
      return { count: 0, transfers: [] } satisfies TransferPage;
    }

    const [transfers, count] = await this.transferService.findAndCount({
      from: query.from === undefined ? undefined : new Date(query.from),
      limit: query.limit,
      offset: query.offset,
      playerId: player?.id,
      roles: query.roles,
      teamId: team?.id,
      to: query.to === undefined ? undefined : new Date(query.to),
      type: query.type,
    });

    return { count, transfers: transfers.map(mapTransfer) } satisfies TransferPage;
  }
}
