import type { MatchLineupsResponse, TournamentPlayerStatsResponse } from "@sarpbc/types";
import {
  Controller,
  Get,
  Param,
  Query,
  Post,
  Body,
  Put,
  Patch,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ParseIntPipe,
  NotFoundException,
  Inject,
} from "@nestjs/common";
import { CachedTournamentRead } from "../cache/cached-tournament.read";
import { CachedTournamentPrizesRead } from "../cache/cached-tournament-prizes.read";
import {
  CreateEmptyBracketDto,
  CreateMatchDto,
  SetMatchBracketDto,
  SetMatchForfeitDto,
  UpdateMatchDto,
  SetMatchVodsDto,
  SetMatchWinnerDto,
} from "./dto/create-match.dto";
import type {
  CreateEmptyBracketInput,
  CreateMatchInput,
  SetMatchBracketInput,
  SetMatchForfeitInput,
  UpdateMatchBody,
  SetMatchVodsInput,
  SetMatchWinnerInput,
} from "./dto/create-match.dto";
import { SetSourceDto } from "../../../common/infrastructure/http/dto/set-source.dto";
import type { SetSourceInput } from "../../../common/infrastructure/http/dto/set-source.dto";
import { CreateTournamentDto, UpdateTournamentDto } from "./dto/create-tournament.dto";
import type { CreateTournamentInput, UpdateTournamentInput } from "./dto/create-tournament.dto";
import { CreateLeagueDto, UpdateLeagueDto } from "./dto/manual-catalog.dto";
import type { CreateLeagueInput, UpdateLeagueInput } from "./dto/manual-catalog.dto";
import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { RequirePermissions } from "../../../user/infrastructure/http/decorator/require-permissions.decorator";
import { PermissionGuard } from "../../../user/infrastructure/http/user.guard";
import type { TournamentQueries } from "../../application/ports";
import { SyncNewTournamentsUseCase } from "../../application/sync/sync-new-tournaments.use-case";
import { SyncPandascoreTournamentUseCase } from "../../application/sync/sync-pandascore-tournament.use-case";
import { TOURNAMENT_QUERIES } from "../competition-queries.tokens";
import { ManualTournamentService } from "../../application/manual-tournament.service";
import { CompetitionDeletionService } from "../../application/competition-deletion.service";
import { CurrentUserId } from "../../../user/infrastructure/http/decorator/current-user.decorator";
import { ManualCatalogService } from "../../application/manual-catalog.service";
import { MatchService } from "../../application/match/match.service";
import { StreamService } from "../../application/stream.service";
import { SetStreamsDto } from "./dto/set-streams.dto";
import type { SetStreamsInput } from "./dto/set-streams.dto";
import { MatchLineupService } from "../../application/match/match-lineup.service";
import type { MatchLineups } from "../../application/match/match-lineup.service";
import { lineupsFromGames } from "../../domain/match-lineup";
import { SetMatchLineupsDto } from "./dto/set-match-lineups.dto";
import type { SetMatchLineupsInput } from "./dto/set-match-lineups.dto";
import type { GameStatsStore } from "../../../match-stats/application/ports";
import { GAME_STATS_STORE } from "../../../match-stats/infrastructure/game-stats.tokens";
import { TournamentPlayerStatsService } from "../../../match-stats/application/tournament-player-stats.service";
import { isRedistributable } from "../../../common/domain/data-source";
import { ViewershipService } from "../../application/viewership.service";
import { SetViewershipDto } from "./dto/set-viewership.dto";
import type { SetViewershipInput } from "./dto/set-viewership.dto";
import { PlayerAwardService } from "../../application/player-award.service";
import { CreatePlayerAwardDto } from "./dto/create-player-award.dto";
import type { CreatePlayerAwardInput } from "./dto/create-player-award.dto";
import { TournamentPrizeService } from "../../application/tournament-prize.service";
import { SetTournamentPrizesDto } from "./dto/set-tournament-prizes.dto";
import type { SetTournamentPrizesInput } from "./dto/set-tournament-prizes.dto";
import { toPatchedDate } from "../../../common/infrastructure/http/dto/iso-date.schema";
import { ListTournamentsQueryDto } from "./dto/list-tournaments-query.dto";
import type { ListTournamentsQueryInput } from "./dto/list-tournaments-query.dto";
import {
  mapProfileMatchListItem,
  mapTournamentMatchListItem,
  withPublicSlug,
} from "./match-list.mapper";
import {
  mapLeague,
  mapTournament,
  mapTournamentDetail,
  mapTournamentListItem,
} from "./tournament.mapper";

@Controller("tournaments")
export class TournamentController {
  constructor(
    @Inject(TOURNAMENT_QUERIES) private readonly tournaments: TournamentQueries,
    private readonly syncNewTournaments: SyncNewTournamentsUseCase,
    private readonly syncTournaments: SyncPandascoreTournamentUseCase,
    private readonly manualTournamentService: ManualTournamentService,
    private readonly matchService: MatchService,
    private readonly tournamentRead: CachedTournamentRead,
    private readonly playerAwardService: PlayerAwardService,
    private readonly tournamentPrizeService: TournamentPrizeService,
    private readonly tournamentPrizesRead: CachedTournamentPrizesRead,
    private readonly catalogService: ManualCatalogService,
    private readonly streamService: StreamService,
    private readonly lineupService: MatchLineupService,
    @Inject(GAME_STATS_STORE) private readonly gameStats: Pick<GameStatsStore, "byMatch">,
    private readonly viewershipService: ViewershipService,
    private readonly playerStatsService: TournamentPlayerStatsService,
    private readonly deletionService: CompetitionDeletionService,
  ) {}

  @Get()
  async find(@Query({ schema: ListTournamentsQueryDto }) query: ListTournamentsQueryInput) {
    const [tournaments, count] = await this.tournaments.find({
      activeOnly: query.activeOnly === true,
      limit: query.limit,
      offset: query.offset,
      pickems: query.pickems,
    });

    return {
      count,
      tournaments: tournaments.map(mapTournamentListItem),
    };
  }

  @Get("leagues")
  async findLeagues() {
    const leagues = await this.catalogService.leagues();

    return { leagues: leagues.map(mapLeague) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post("leagues")
  async createLeague(@Body({ schema: CreateLeagueDto }) dto: CreateLeagueInput) {
    return { league: mapLeague(await this.catalogService.createLeague(dto)) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Patch("leagues/:leagueId")
  async updateLeague(
    @Param("leagueId") leagueId: string,
    @Body({ schema: UpdateLeagueDto }) dto: UpdateLeagueInput,
  ) {
    return { league: mapLeague(await this.catalogService.updateLeague(leagueId, dto)) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("leagues/:leagueId/source")
  async setLeagueSource(
    @Param("leagueId") leagueId: string,
    @Body({ schema: SetSourceDto }) body: SetSourceInput,
  ) {
    return {
      league: mapLeague(await this.catalogService.setLeagueSource(leagueId, body.sourceUrl)),
    };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get("without-matches")
  async findWithoutMatches() {
    const tournaments = await this.tournaments.findPandascoreWithoutMatches();

    return { tournaments };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post()
  async create(@Body({ schema: CreateTournamentDto }) dto: CreateTournamentInput) {
    const tournament = await this.manualTournamentService.create(dto);

    return { tournament: mapTournamentDetail(tournament) };
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const tournament = await this.tournamentRead.findById(id);

    if (!tournament) {
      throw new NotFoundException(`Tournament with id "${id}" not found`);
    }

    return { tournament };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Body({ schema: UpdateTournamentDto }) dto: UpdateTournamentInput,
  ) {
    const tournament = await this.manualTournamentService.update(id, dto);

    return { tournament: mapTournamentDetail(tournament) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put(":id/source")
  async setSource(@Param("id") id: string, @Body({ schema: SetSourceDto }) body: SetSourceInput) {
    const tournament = await this.manualTournamentService.setSource(id, body.sourceUrl);

    return { tournament: mapTournamentDetail(tournament) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get(":id/deletion-summary")
  async deletionSummary(@Param("id") id: string) {
    return await this.deletionService.preview({ id, kind: "tournament" });
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param("id") id: string, @CurrentUserId() userId: string) {
    await this.deletionService.delete({ id, kind: "tournament" }, userId);
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post("sync/additions")
  async syncPandascoreAdditions() {
    const sync = await this.syncNewTournaments.execute();

    return { success: true, sync };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post("sync/pandascore/:pandascoreId")
  async syncTournamentByPandascoreId(@Param("pandascoreId", ParseIntPipe) pandascoreId: number) {
    if (pandascoreId <= 0) {
      throw new BadRequestException("pandascoreId must be a positive integer");
    }

    const outcome = await this.syncTournaments.executeByPandascoreId(pandascoreId);

    return {
      pandascoreId,
      proposedLink: outcome.kind === "proposed" ? outcome.link : null,
      success: true,
      tournamentId: outcome.kind === "imported" ? outcome.tournament.id : null,
    };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post(":id/sync")
  async syncTournamentFromPandascore(@Param("id") id: string) {
    await this.syncTournaments.execute(id);

    return {
      success: true,
    };
  }

  @Post(":tournamentId/enable-pickems")
  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  async setPickemsEnabled(
    @Param("tournamentId") tournamentId: string,
    @Body("enabled") enabled: boolean,
  ) {
    await this.manualTournamentService.setPickemsEnabled(tournamentId, enabled);

    return { success: true };
  }

  @Get(":id/matches")
  async getMatchesByTournament(@Param("id") id: string) {
    const matches = await this.matchService.getMatchesByTournament(id);

    return { matches: matches.map(mapTournamentMatchListItem) };
  }

  @Get(":id/player-stats")
  async getPlayerStats(@Param("id") id: string) {
    const tournament = await this.tournamentRead.findById(id);

    if (!tournament || !isRedistributable(tournament.source)) {
      throw new NotFoundException(`Tournament with id "${id}" not found`);
    }

    return (await this.playerStatsService.forStages([
      tournament,
    ])) satisfies TournamentPlayerStatsResponse;
  }

  @Get(":id/awards")
  async getAwardsByTournament(@Param("id") id: string) {
    const awards = await this.playerAwardService.findByTournamentId(id);

    return { awards };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post(":id/awards")
  async createAward(
    @Param("id") tournamentId: string,
    @Body({ schema: CreatePlayerAwardDto }) dto: CreatePlayerAwardInput,
  ) {
    const award = await this.playerAwardService.create(
      tournamentId,
      dto.participantId,
      dto.playerId,
      dto.awardType,
      dto.sourceUrl,
    );

    return { award };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("awards/:awardId/source")
  async setAwardSource(
    @Param("awardId") awardId: string,
    @Body({ schema: SetSourceDto }) body: SetSourceInput,
  ) {
    return { award: await this.playerAwardService.setSource(awardId, body.sourceUrl) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Delete(":id/awards/:awardId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAward(@Param("id") tournamentId: string, @Param("awardId") awardId: string) {
    await this.playerAwardService.delete(tournamentId, awardId);
  }

  @Get(":id/prizes")
  async getPrizes(@Param("id") id: string) {
    return await this.tournamentPrizesRead.findByTournamentId(id);
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put(":id/prizes")
  async setPrizes(
    @Param("id") tournamentId: string,
    @Body({ schema: SetTournamentPrizesDto }) dto: SetTournamentPrizesInput,
  ) {
    return await this.tournamentPrizeService.setDistribution(tournamentId, dto.prizes);
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post(":id/matches")
  async createMatch(
    @Param("id") tournamentId: string,
    @Body({ schema: CreateMatchDto }) matchData: CreateMatchInput,
  ) {
    const match = await this.matchService.createMatch(tournamentId, {
      ...matchData,
      beginAt:
        matchData.beginAt !== undefined && matchData.beginAt !== ""
          ? new Date(matchData.beginAt)
          : undefined,
      endAt:
        matchData.endAt !== undefined && matchData.endAt !== ""
          ? new Date(matchData.endAt)
          : undefined,
    });

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Post(":id/bracket")
  async createEmptyBracket(
    @Param("id") tournamentId: string,
    @Body({ schema: CreateEmptyBracketDto }) body: CreateEmptyBracketInput,
  ) {
    const matches = await this.matchService.createEmptyBracket(tournamentId, body);

    return { matches: matches.map(mapTournamentMatchListItem) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/bracket")
  async setMatchBracket(
    @Param("matchId") matchId: string,
    @Body({ schema: SetMatchBracketDto }) body: SetMatchBracketInput,
  ) {
    const match = await this.matchService.updateMatch(matchId, body);

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/winner")
  async setMatchWinner(
    @Param("matchId") matchId: string,
    @Body({ schema: SetMatchWinnerDto }) body: SetMatchWinnerInput,
  ) {
    const match = await this.matchService.setMatchWinner(matchId, body.winnerId);

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Patch("matches/:matchId")
  async updateMatch(
    @Param("matchId") matchId: string,
    @Body({ schema: UpdateMatchDto }) { beginAt, endAt, ...body }: UpdateMatchBody,
  ) {
    const match = await this.matchService.updateMatch(matchId, {
      ...body,
      beginAt: toPatchedDate(beginAt),
      endAt: toPatchedDate(endAt),
    });

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/vods")
  async setMatchVods(
    @Param("matchId") matchId: string,
    @Body({ schema: SetMatchVodsDto }) body: SetMatchVodsInput,
  ) {
    const match = await this.matchService.setVods(matchId, body.vods);

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/source")
  async setMatchSource(
    @Param("matchId") matchId: string,
    @Body({ schema: SetSourceDto }) body: SetSourceInput,
  ) {
    const match = await this.matchService.setSource(matchId, body.sourceUrl);

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/forfeit")
  async setMatchForfeit(
    @Param("matchId") matchId: string,
    @Body({ schema: SetMatchForfeitDto }) body: SetMatchForfeitInput,
  ) {
    const match = await this.matchService.setForfeit(matchId, body.participantId);

    return { match: withPublicSlug(match) };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get("matches/:matchId/streams")
  async getMatchStreams(@Param("matchId") matchId: string) {
    return await this.streamService.find({ id: matchId, kind: "match" });
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/streams")
  async setMatchStreams(
    @Param("matchId") matchId: string,
    @Body({ schema: SetStreamsDto }) body: SetStreamsInput,
  ) {
    return await this.streamService.set({ id: matchId, kind: "match" }, body.streams, "manual");
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get("matches/:matchId/lineups")
  async getMatchLineups(@Param("matchId") matchId: string) {
    return (await this.lineupsResponse(
      matchId,
      this.lineupService.find(matchId),
    )) satisfies MatchLineupsResponse;
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get("matches/:matchId/viewership")
  async getMatchViewership(@Param("matchId") matchId: string) {
    return await this.viewershipService.find({ id: matchId, kind: "match" });
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/lineups")
  async setMatchLineups(
    @Param("matchId") matchId: string,
    @Body({ schema: SetMatchLineupsDto }) body: SetMatchLineupsInput,
  ) {
    return (await this.lineupsResponse(
      matchId,
      this.lineupService.set(matchId, body.lineups),
    )) satisfies MatchLineupsResponse;
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put("matches/:matchId/viewership")
  async setMatchViewership(
    @Param("matchId") matchId: string,
    @Body({ schema: SetViewershipDto }) body: SetViewershipInput,
  ) {
    return await this.viewershipService.set({ id: matchId, kind: "match" }, body.viewership);
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get(":id/streams")
  async getTournamentStreams(@Param("id") id: string) {
    return await this.streamService.find({ id, kind: "tournament" });
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Put(":id/streams")
  async setTournamentStreams(
    @Param("id") id: string,
    @Body({ schema: SetStreamsDto }) body: SetStreamsInput,
  ) {
    return await this.streamService.set({ id, kind: "tournament" }, body.streams, "manual");
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Delete("matches/:matchId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMatch(@Param("matchId") matchId: string) {
    await this.matchService.deleteMatch(matchId);
  }

  @Get("player/:playerId")
  async getTournamentsByPlayer(@Param("playerId") playerId: string) {
    const tournaments = await this.tournaments.getTournamentsByPlayer(playerId);

    return { tournaments: tournaments.map((tournament) => mapTournament(tournament)) };
  }

  @Get("matches/team/:teamId")
  async getMatchesByTeam(@Param("teamId") teamId: string) {
    const matches = await this.matchService.getMatchesByTeam(teamId);

    return { matches: matches.map(mapProfileMatchListItem) };
  }

  private async lineupsResponse(matchId: string, pending: Promise<MatchLineups>) {
    const lineups = await pending;

    return {
      ...lineups,
      suggested: lineupsFromGames(await this.gameStats.byMatch(matchId)),
    } satisfies MatchLineupsResponse;
  }
}
