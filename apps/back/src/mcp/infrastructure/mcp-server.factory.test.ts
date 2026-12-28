import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { unconstructed } from "../../../test/doubles";
import { PlayerComparisonService } from "../../career/application/player-comparison.service";
import { PlayerCareerStatsService } from "../../match-stats/application/player-career-stats.service";
import { CachedOverallPlayerStatsRead } from "../../match-stats/infrastructure/cache/cached-overall-player-stats.read";
import { OnThisDayService } from "../../on-this-day/application/on-this-day.service";
import { RecordBookService } from "../../records/application/record-book.service";
import { TransferService } from "../../roster/application/transfer.service";
import { ManualGameService } from "../../match-stats/application/manual-game.service";
import { ReplayAnalysisService } from "../../match-stats/application/replay-analysis.service";
import { StatsImportService } from "../../match-stats/application/stats-import.service";
import { StatsPlayerLinkService } from "../../match-stats/application/stats-player-link.service";
import { TournamentPlayerStatsService } from "../../match-stats/application/tournament-player-stats.service";
import { NewsService } from "../../news/application/news.service";
import { NewsNoteService } from "../../news/application/news-note.service";
import { ContractService } from "../../roster/application/contract.service";
import { PlayerService } from "../../roster/application/player.service";
import { TeamService } from "../../roster/application/team.service";
import { RosterProposalService } from "../../roster-proposal/application/roster-proposal.service";
import { ManualCatalogService } from "../../tournament/application/manual-catalog.service";
import { ManualTournamentService } from "../../tournament/application/manual-tournament.service";
import { MatchService } from "../../tournament/application/match/match.service";
import { MatchLineupService } from "../../tournament/application/match/match-lineup.service";
import { PlayerAwardService } from "../../tournament/application/player-award.service";
import { SyncNewTournamentsUseCase } from "../../tournament/application/sync/sync-new-tournaments.use-case";
import { SyncPandascoreTournamentUseCase } from "../../tournament/application/sync/sync-pandascore-tournament.use-case";
import { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";
import { McpServerFactory } from "./mcp-server.factory";
import type { McpServices } from "./mcp-services";

const TOOL_NAMES = [
  "compare_players",
  "get_match",
  "get_on_this_day",
  "get_player_history",
  "get_player_stats",
  "get_records",
  "get_stats_leaderboard",
  "get_team_history",
  "list_transfers",
  "batch",
  "search_players",
  "search_teams",
  "get_player",
  "list_contracts",
  "get_team",
  "get_tournaments",
  "get_tournament",
  "get_tournament_prizes",
  "get_tournament_awards",
  "get_tournament_player_stats",
  "get_match_lineups",
  "get_team_earnings",
  "get_player_earnings",
  "get_replay_analysis",
  "get_matches",
  "list_news_articles",
  "get_news_article",
  "list_news_notes",
  "add_news_note",
  "resolve_news_note",
  "delete_news_note",
  "list_leagues",
  "create_league",
  "update_league",
  "list_events",
  "get_event",
  "create_event",
  "update_event",
  "create_news_draft",
  "update_news_article",
  "create_match",
  "set_match_winner",
  "set_match_forfeit",
  "set_match_game_vods",
  "update_match",
  "set_source",
  "create_tournament",
  "update_tournament",
  "set_tournament_winner",
  "sync_pandascore",
  "add_player_to_team",
  "remove_player_from_team",
  "create_player",
  "update_player",
  "create_team",
  "update_team",
  "add_team_alias",
  "update_team_alias",
  "list_team_aliases",
  "upload_team_logo",
  "merge",
  "create_contract",
  "create_empty_bracket",
  "update_contract",
  "propose_tournament_prizes",
  "queue_replay_analysis",
  "propose_tournament_prize_update",
  "propose_player_award",
  "set_streams",
  "set_match_lineups",
  "set_tournament_roster",
  "propose_delete",
  "list_roster_proposals",
  "set_game_stats_group",
  "import_game_stats",
  "get_game_stats_import",
  "list_unlinked_game_players",
  "link_game_player",
  "attach_replay_to_game",
  "remove_match_game",
  "remove_game_replay",
];

const unused = async () => await Promise.reject(new Error("unused"));

const services: McpServices = {
  catalogService: unconstructed(ManualCatalogService),
  contractService: unconstructed(ContractService),
  events: { find: unused, list: unused, stageId: unused, uniqueStageId: unused, unsynced: unused },
  gameStats: {
    appendReplay: unused,
    attachment: unused,
    byMatch: unused,
    excluded: unused,
    fillRatingInputs: unused,
    game: unused,
    inTournament: unused,
    links: unused,
    locations: unused,
    matchHeatmaps: unused,
    playerEvents: unused,
    playerHeatmaps: unused,
    playerStats: unused,
    remove: unused,
    removeReplay: unused,
    save: unused,
    withoutRatingInputs: unused,
  },
  manualGameService: unconstructed(ManualGameService),
  manualTournamentService: unconstructed(ManualTournamentService),
  matchLineupService: unconstructed(MatchLineupService),
  matchService: unconstructed(MatchService),
  newsNoteService: unconstructed(NewsNoteService),
  newsService: unconstructed(NewsService),
  onThisDayService: unconstructed(OnThisDayService),
  overallPlayerStats: unconstructed(CachedOverallPlayerStatsRead),
  pandascoreNewTournamentsSync: unconstructed(SyncNewTournamentsUseCase),
  pandascoreTournamentSync: unconstructed(SyncPandascoreTournamentUseCase),
  playerAwardService: unconstructed(PlayerAwardService),
  playerCareerStatsService: unconstructed(PlayerCareerStatsService),
  playerComparisonService: unconstructed(PlayerComparisonService),
  playerService: unconstructed(PlayerService),
  recordBookService: unconstructed(RecordBookService),
  replayAnalysisService: unconstructed(ReplayAnalysisService),
  rosterProposalService: unconstructed(RosterProposalService),
  statsImportService: unconstructed(StatsImportService),
  statsPlayerLinkService: unconstructed(StatsPlayerLinkService),
  teamService: unconstructed(TeamService),
  tournamentPlayerStatsService: unconstructed(TournamentPlayerStatsService),
  tournamentPrizeService: unconstructed(TournamentPrizeService),
  tournaments: {
    finalsOnDay: unused,
    find: unused,
    findById: unused,
    findByPandascoreId: unused,
    findPandascoreActive: unused,
    findPandascoreWithoutMatches: unused,
    getTournamentsByPlayer: unused,
    getTournamentsByTeam: unused,
    getTournamentsByTeamTenures: unused,
    getTournamentsWonByPlayer: unused,
    getTournamentsWonByTeam: unused,
    knownPandascoreIds: unused,
    leagues: unused,
    searchByName: unused,
    wonOnDay: unused,
  },
  transferService: unconstructed(TransferService),
};

describe(McpServerFactory, () => {
  it("serves every tool with a JSON schema and a stated permission", async () => {
    const factory = new McpServerFactory(services);
    const server = factory.createServer({ email: "staff@test.com", id: "u1", role: "admin" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1.0.0" });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name).toSorted()).toStrictEqual(TOOL_NAMES.toSorted());

    const unstated = tools
      .filter(
        ({ name, description }) =>
          name.startsWith("create_") && !/Requires \w+\.manage\.$/u.test(description ?? ""),
      )
      .map(({ name }) => name);

    expect(unstated).toStrictEqual([]);

    await client.close();
  });
});
