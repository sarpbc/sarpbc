import { MatchDto } from "../dto/match.dto";
import { mapOfficialMatchStreams } from "./official-match-streams";

export const toUpsertMatchCommand = (dto: MatchDto) => ({
  beginAt: dto.begin_at === undefined ? undefined : new Date(dto.begin_at),
  endAt: dto.end_at === undefined ? undefined : new Date(dto.end_at),
  forfeit: dto.forfeit,
  name: dto.name ?? "TBD",
  numberOfGames: dto.number_of_games ?? 0,
  officialStreams: mapOfficialMatchStreams(dto.streams_list),
  opponentPandascoreIds: dto.opponents.flatMap(({ opponent }) =>
    opponent?.id !== undefined && opponent.id !== 0 ? [opponent.id] : [],
  ),
  opponentSlugs: dto.opponents.flatMap(({ opponent }) =>
    opponent?.slug !== undefined && opponent.slug !== "" ? [opponent.slug] : [],
  ),
  pandascoreId: dto.id,
  previousMatches: dto.previous_matches.map((previousMatch) => ({
    matchPandascoreId: previousMatch.match_id,
    type: previousMatch.type,
  })),
  results: dto.results.map((result) => ({ score: result.score, teamPandascoreId: result.team_id })),
  status: dto.status,
  tournamentPandascoreId: dto.tournament_id,
  winnerPandascoreTeamId: dto.winner_id ?? null,
});
