import { EntityManager } from "@mikro-orm/postgresql";
import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { ContractService } from "../../roster/application/contract.service";
import { PlayerService } from "../../roster/application/player.service";
import { RosterMergeService } from "../../roster/application/roster-merge.service";
import { RosterModule } from "../../roster/infrastructure/roster.module";
import { TeamLogoService } from "../../roster/application/team-logo.service";
import { TeamService } from "../../roster/application/team.service";
import { TeamAliasService } from "../../roster/application/team-alias.service";
import { UserService } from "../../user/application/user.service";
import { UserModule } from "../../user/infrastructure/user.module";
import { PlayerAwardService } from "../../tournament/application/player-award.service";
import { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";
import { MatchService } from "../../tournament/application/match/match.service";
import { StreamService } from "../../tournament/application/stream.service";
import { MatchLineupService } from "../../tournament/application/match/match-lineup.service";
import { ViewershipService } from "../../tournament/application/viewership.service";
import { CircuitService } from "../../circuit/application/circuit.service";
import { CircuitModule } from "../../circuit/infrastructure/circuit.module";
import { SeasonService } from "../../season/application/season.service";
import { SeasonModule } from "../../season/infrastructure/season.module";
import { ManualTournamentService } from "../../tournament/application/manual-tournament.service";
import { CompetitionDeletionService } from "../../tournament/application/competition-deletion.service";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { SyncPandascoreTournamentUseCase } from "../../tournament/application/sync/sync-pandascore-tournament.use-case";
import { RosterProposalService } from "../application/roster-proposal.service";
import { RosterProposalController } from "./http/roster-proposal.controller";
import { RosterProposal } from "./persistence/roster-proposal.entity";
import type { Tokens } from "../../common/infrastructure/construct";
import {
  MikroRosterProposalTransaction,
  rosterProposalStore,
} from "./persistence/roster-proposal.store";

type InjectedServices =
  ConstructorParameters<typeof RosterProposalService> extends [unknown, unknown, ...infer Services]
    ? Services
    : never;

const SERVICES = [
  PlayerService,
  TeamService,
  ContractService,
  RosterMergeService,
  UserService,
  TournamentPrizeService,
  PlayerAwardService,
  TeamLogoService,
  MatchService,
  StreamService,
  MatchLineupService,
  ViewershipService,
  CircuitService,
  TeamAliasService,
  SeasonService,
  ManualTournamentService,
  CompetitionDeletionService,
  SyncPandascoreTournamentUseCase,
] satisfies Tokens<InjectedServices>;

@Module({
  controllers: [RosterProposalController],
  exports: [RosterProposalService],
  imports: [
    MikroOrmModule.forFeature([RosterProposal]),
    RosterModule,
    UserModule,
    TournamentModule,
    CircuitModule,
    SeasonModule,
  ],
  providers: [
    {
      inject: [EntityManager, ...SERVICES],
      provide: RosterProposalService,
      useFactory: (em: EntityManager, ...services: InjectedServices) =>
        new RosterProposalService(
          rosterProposalStore(em),
          new MikroRosterProposalTransaction(em),
          ...services,
        ),
    },
  ],
})
export class RosterProposalModule {}
