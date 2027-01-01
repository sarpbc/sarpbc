import { Module, OnModuleInit } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MikroOrmModule } from "@mikro-orm/nestjs";
import { EntityManager } from "@mikro-orm/postgresql";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { log } from "evlog";
import { PlayerController } from "./http/player.controller";
import { TeamController } from "./http/team.controller";
import { TransferController } from "./http/transfer.controller";
import { PlayerService } from "../application/player.service";
import { TeamService } from "../application/team.service";
import { ContractService } from "../application/contract.service";
import { TransferService } from "../application/transfer.service";
import { RosterMergeService } from "../application/roster-merge.service";
import { SyncPandascoreTeamsUseCase } from "../application/sync-pandascore-teams.use-case";
import { Player } from "./persistence/player.entity";
import { Team } from "./persistence/team.entity";
import { Contract } from "./persistence/contract.entity";
import { PlayerPhoto } from "./persistence/player-photo.entity";
import { MikroContractStore } from "./persistence/contract.store";
import { MikroPhotoStore } from "./persistence/photo.store";
import { MikroPlayerStore } from "./persistence/player.store";
import { MikroRosterMergeTransaction } from "./persistence/roster-merge.transaction";
import { MikroRosterTransaction } from "./persistence/roster.transaction";
import { MikroTeamAliasTransaction } from "./persistence/team-alias.transaction";
import { MikroTeamStore } from "./persistence/team.store";
import { MikroCurrentRosterWriter } from "./persistence/current-roster.writer";
import { MatchStatsRosterReferences } from "../../match-stats/infrastructure/persistence/roster-references.mover";
import { TournamentRosterReferences } from "../../tournament/infrastructure/persistence/roster-references.mover";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { OnThisDayRosterReferences } from "../../on-this-day/infrastructure/persistence/roster-references.mover";
import { PandascoreModule } from "../../pandascore/infrastructure/pandascore.module";
import { PandascoreCurrentRosterSource } from "../../pandascore/infrastructure/pandascore-current-roster-source";
import { TeamLogoService } from "../application/team-logo.service";
import { TeamAliasService } from "../application/team-alias.service";
import { R2Service } from "../../storage/infrastructure/r2.service";
import { StorageModule } from "../../storage/infrastructure/storage.module";
import { HttpsTeamLogoSource } from "./logo/https-team-logo-source";
import { R2TeamLogoStorage } from "./logo/r2-team-logo-storage";
import { SharpTeamLogoImages } from "./logo/sharp-team-logo-images";
import { construct } from "../../common/infrastructure/construct";
import { RedisModule } from "../../infrastructure/redis/redis.module";
import { RedisService } from "../../infrastructure/redis/redis.service";
import { CachedTransfersRead } from "./cache/cached-transfers.read";
import { RosterChangedPublisher } from "./roster-changed.publisher";
import { TransfersCacheListener } from "./transfers-cache.listener";

@Module({
  controllers: [PlayerController, TeamController, TransferController],
  exports: [
    PlayerService,
    TransferService,
    TeamService,
    TeamAliasService,
    ContractService,
    RosterMergeService,
    TeamLogoService,
    RosterChangedPublisher,
  ],
  imports: [
    RedisModule,
    MikroOrmModule.forFeature([Player, Team, Contract, PlayerPhoto]),
    TournamentModule,
    PandascoreModule,
    StorageModule,
    ConfigModule,
  ],
  providers: [
    construct(MikroPlayerStore, [EntityManager]),
    construct(MikroTeamStore, [EntityManager]),
    construct(MikroContractStore, [EntityManager]),
    construct(MikroPhotoStore, [EntityManager]),
    RosterChangedPublisher,
    TransfersCacheListener,
    construct(CachedTransfersRead, [RedisService]),
    construct(MikroRosterTransaction, [EntityManager, RosterChangedPublisher]),
    {
      inject: [EntityManager, RosterChangedPublisher],
      provide: MikroRosterMergeTransaction,
      useFactory: (em: EntityManager, changed: RosterChangedPublisher) =>
        new MikroRosterMergeTransaction(
          em,
          (tx) => {
            const competition = new TournamentRosterReferences(tx);

            return {
              foldSharedStages: async (from, to) => await competition.foldSharedStages(from, to),
              matchesBetween: async (teamId, otherTeamId) =>
                await competition.matchesBetween(teamId, otherTeamId),
              movers: [
                new MatchStatsRosterReferences(tx),
                new OnThisDayRosterReferences(tx),
                competition,
              ],
            };
          },
          changed,
        ),
    },
    construct(MikroCurrentRosterWriter, [EntityManager, RosterChangedPublisher]),
    construct(SyncPandascoreTeamsUseCase, [
      MikroCurrentRosterWriter,
      PandascoreCurrentRosterSource,
    ]),
    construct(PlayerService, [MikroPlayerStore, MikroPhotoStore, MikroRosterTransaction]),
    {
      inject: [MikroTeamStore, MikroRosterTransaction, EntityManager],
      provide: TeamService,
      useFactory: (teams: MikroTeamStore, transaction: MikroRosterTransaction, em: EntityManager) =>
        new TeamService(teams, transaction, new TournamentRosterReferences(em)),
    },
    construct(ContractService, [MikroContractStore, MikroTeamStore, MikroRosterTransaction]),
    construct(TransferService, [MikroContractStore]),
    construct(RosterMergeService, [MikroRosterMergeTransaction]),
    {
      inject: [EntityManager, RosterChangedPublisher],
      provide: TeamAliasService,
      useFactory: (em: EntityManager, changed: RosterChangedPublisher) =>
        new TeamAliasService(new MikroTeamAliasTransaction(em, changed)),
    },
    {
      inject: [R2Service],
      provide: TeamLogoService,
      useFactory: (storage: R2Service) =>
        new TeamLogoService(
          new HttpsTeamLogoSource({ lookup, request }),
          new SharpTeamLogoImages(),
          new R2TeamLogoStorage(storage),
        ),
    },
  ],
})
export class RosterModule implements OnModuleInit {
  constructor(
    private readonly syncPandascoreTeams: SyncPandascoreTeamsUseCase,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    if (this.configService.get<boolean>("pandascore_sync_on_boot") === true) {
      void this.seedTeams();
    }
  }

  private async seedTeams() {
    try {
      await this.syncPandascoreTeams.seed();
    } catch (error) {
      log.error({
        component: RosterModule.name,
        error: error instanceof Error ? error : new Error(String(error)),
        job: "module_init",
        message: "Failed to initialize teams on module init",
      });
    }
  }
}
