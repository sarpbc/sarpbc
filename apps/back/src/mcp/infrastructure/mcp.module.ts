import { Module } from "@nestjs/common";
import { MatchStatsModule } from "../../match-stats/infrastructure/match-stats.module";
import { RosterModule } from "../../roster/infrastructure/roster.module";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { NewsModule } from "../../news/infrastructure/news.module";
import { RosterProposalModule } from "../../roster-proposal/infrastructure/roster-proposal.module";
import { McpAccessTokenVerifier } from "./auth/mcp-access-token";
import { McpAuthGuard } from "./auth/mcp-auth.guard";
import { McpConnectionsController } from "./auth/mcp-connections.controller";
import { McpResourceSeeder } from "./auth/mcp-resource.seeder";
import { OAuthDiscoveryController } from "./auth/oauth-discovery.controller";
import { McpController } from "./mcp.controller";
import { McpServerFactory } from "./mcp-server.factory";
import { mcpServicesProvider } from "./mcp-services";

@Module({
  controllers: [McpController, McpConnectionsController, OAuthDiscoveryController],
  imports: [RosterModule, TournamentModule, NewsModule, RosterProposalModule, MatchStatsModule],
  providers: [
    mcpServicesProvider,
    McpServerFactory,
    McpAccessTokenVerifier,
    McpAuthGuard,
    McpResourceSeeder,
  ],
})
export class McpModule {}
