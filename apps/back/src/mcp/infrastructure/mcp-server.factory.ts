import { Inject, Injectable } from "@nestjs/common";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpUser } from "./mcp-user";
import type { McpTool } from "./define-tool";
import { registerTools } from "./define-tool";
import { MCP_SERVICES } from "./mcp-services";
import type { McpServices } from "./mcp-services";
import { redistributableCompetition } from "./redistributable-competition";
import { batchTool } from "./tools/batch-tool";
import { eventTools } from "./tools/event-tools";
import { gameStatsTools } from "./tools/game-stats-tools";
import { newsNoteTools } from "./tools/news-note-tools";
import { readTools } from "./tools/read-tools";
import { prizeTools } from "./tools/prize-tools";
import { rosterTools } from "./tools/roster-tools";
import { sourceTools } from "./tools/source-tools";
import { statsTools } from "./tools/stats-tools";
import { writeTools } from "./tools/write-tools";

const INSTRUCTIONS = `sarpbc.org staff tools for Rocket League esports data.
- Read before writing: search_players, search_teams, get_tournament and list_roster_proposals avoid duplicates and give the ids writes need.
- Players, teams, contracts, rosters, lineups, prizes, awards, streams and deletions are proposals: nothing changes until staff approve them in the admin app. Tournaments, matches, scores and news drafts are written directly.
- Chain work with batch: one request runs many calls in order, and "$<step id>.<path>" passes an earlier result to a later step. A create_team or create_player proposal returns an entityRef that later proposals accept before approval, so a new team, its players and their contracts go out together and staff approve them in order.
- Every write needs a public sourceUrl. Never Liquipedia, a mirror of it or BLAST.tv.`;

@Injectable()
export class McpServerFactory {
  private readonly tools: readonly McpTool[];

  constructor(@Inject(MCP_SERVICES) services: McpServices) {
    const competition = redistributableCompetition(services);

    const tools = [
      ...readTools({ ...services, competition }),
      ...statsTools(services),
      ...eventTools({ ...services, competition }),
      ...writeTools(services),
      ...newsNoteTools(services),
      ...sourceTools(services),
      ...rosterTools(services),
      ...prizeTools(services),
      ...gameStatsTools(services),
    ];

    this.tools = [...tools, batchTool(tools)];
  }

  createServer(user: McpUser) {
    const server = new McpServer(
      { name: "sarpbc-staff-mcp", version: "1.1.0" },
      { capabilities: { logging: {} }, instructions: INSTRUCTIONS },
    );

    registerTools(server, user, this.tools);

    return server;
  }
}
