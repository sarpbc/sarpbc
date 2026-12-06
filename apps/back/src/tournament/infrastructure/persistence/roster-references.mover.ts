import type { EntityManager } from "@mikro-orm/postgresql";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import { Player } from "../../../roster/infrastructure/roster-persistence";
import type { TeamMergeCarry, TeamMergeStage, TeamMergeTransfer } from "@sarpbc/types";
import { z } from "zod";
import { mapSequentially } from "../../../common/application/sequentially";
import type {
  RosterReferenceMover,
  TeamCompetitionUsage,
  TeamParticipationMerge,
} from "../../../roster/application/ports";
import { MatchLineupPlayer } from "./match-lineup.entities";
import { PlayerAward } from "./player-award.entities";
import { Match } from "./match.entity";
import { MatchResult } from "./match-result.entity";
import { Tournament } from "./tournament.entity";
import { TournamentParticipant } from "./tournament-participant.entity";
import { TournamentPrize } from "./tournament-prize.entities";

const MATCHES_BETWEEN = `
  select distinct "m"."id", "m"."name"
  from "match" "m"
  join "match_participants" "a" on "a"."match_id" = "m"."id"
  join "tournament_participant" "pa" on "pa"."id" = "a"."tournament_participant_id"
  join "match_participants" "b" on "b"."match_id" = "m"."id"
  join "tournament_participant" "pb" on "pb"."id" = "b"."tournament_participant_id"
  where "pa"."team_id" = ? and "pb"."team_id" = ?
  order by "m"."name", "m"."id"`;

const COPY_ROSTER = `
  insert into "tournament_participant_players" ("tournament_participant_id", "player_id")
  select ?, "player_id" from "tournament_participant_players" where "tournament_participant_id" = ?
  on conflict do nothing`;

const REPOINT_PARTICIPANT = [
  `update "match_participants" set "tournament_participant_id" = ? where "tournament_participant_id" = ?`,
  `update "match_game" set "blue_participant_id" = ? where "blue_participant_id" = ?`,
  `update "match_game" set "orange_participant_id" = ? where "orange_participant_id" = ?`,
  `update "pickem_choice" set "picked_participant_id" = ? where "picked_participant_id" = ?`,
];

const matchupRows = z.array(z.object({ id: z.string(), name: z.string() }));

export class TournamentRosterReferences
  implements RosterReferenceMover, TeamParticipationMerge, TeamCompetitionUsage
{
  constructor(private readonly em: EntityManager) {}

  async movePlayer(from: string, to: string) {
    const { em } = this;

    const clashes = await em.count(TournamentParticipant, {
      players: from,
      team: null,
      tournament: { participants: { players: to, team: null } },
    });

    if (clashes > 0) {
      throw new ConflictError(
        "Both players are participants without a team in the same tournament. Remove one of them from that tournament before merging.",
      );
    }

    await em.nativeUpdate(PlayerAward, { player: from }, { player: to });
    const keptLineups = await em.find(MatchLineupPlayer, { player: to }, { fields: ["match"] });
    await em.nativeDelete(MatchLineupPlayer, {
      match: { $in: keptLineups.map(({ match }) => match.id) },
      player: from,
    });
    await em.nativeUpdate(MatchLineupPlayer, { player: from }, { player: to });

    const participants = await em.find(
      TournamentParticipant,
      { players: from },
      { populate: ["players"] },
    );

    for (const participant of participants) {
      participant.players.remove(em.getReference(Player, from));
      participant.players.add(em.getReference(Player, to));
    }

    const prizes = await em.find(TournamentPrize, { players: from }, { populate: ["players"] });

    for (const prize of prizes) {
      prize.players.remove(em.getReference(Player, from));
      prize.players.add(em.getReference(Player, to));
    }
  }

  async moveTeam(from: string, to: string) {
    await this.em.nativeUpdate(TournamentParticipant, { team: from }, { team: to });
    await this.foldPrizes(from, to);
  }

  async matchesBetween(teamId: string, otherTeamId: string) {
    return matchupRows.parse(await this.em.execute(MATCHES_BETWEEN, [teamId, otherTeamId]));
  }

  async foldSharedStages(from: string, to: string) {
    const { em } = this;

    const participants = await em.find(
      TournamentParticipant,
      { team: { $in: [from, to] } },
      { disableIdentityMap: true, orderBy: { createdAt: "asc" }, populate: ["players"] },
    );

    const kept = new Map(
      participants
        .filter(({ team }) => team?.id === to)
        .toReversed()
        .map((participant) => [participant.tournament.id, participant]),
    );

    const folded = [...kept.values()].flatMap((target) => {
      const sources = participants.filter(
        ({ team, tournament }) => team?.id === from && tournament.id === target.tournament.id,
      );

      return sources.length > 0 ? [{ sources, target }] : [];
    });

    const prizes = await em.find(
      TournamentPrize,
      {
        team: { $in: [from, to] },
        tournament: { $in: folded.map(({ target }) => target.tournament.id) },
      },
      { disableIdentityMap: true, fields: ["team", "tournament"] },
    );

    const prized = (teamId: string, stageId: string) =>
      prizes.some(({ team, tournament }) => team.id === teamId && tournament.id === stageId);

    const stages = await mapSequentially(folded, async ({ sources, target }) => {
      const stageId = target.tournament.id;
      const carried = new Set<TeamMergeCarry>();
      let { placement, rosterSourceUrl } = target;
      let rostered = target.players.length > 0;
      let awards = 0;
      let matches = 0;

      if (prized(from, stageId)) {
        if (prized(to, stageId)) {
          await em.nativeDelete(TournamentPrize, { team: from, tournament: stageId });
        } else {
          carried.add("prize");
        }
      }

      await mapSequentially(sources, async (source) => {
        if (placement === null && source.placement !== null) {
          ({ placement } = source);
          carried.add("placement");
        }

        if (!rostered && source.players.length > 0) {
          await em.execute(COPY_ROSTER, [target.id, source.id]);
          rosterSourceUrl ??= source.rosterSourceUrl;
          rostered = true;
          carried.add("roster");
        }

        matches += await em.count(Match, { participants: source.id });
        awards += await em.nativeUpdate(
          PlayerAward,
          { participant: source.id },
          { participant: target.id },
        );
        await this.repoint(source.id, target.id);
      });

      await em.nativeUpdate(
        TournamentParticipant,
        { id: target.id },
        { placement, rosterSourceUrl },
      );

      return {
        awards,
        carried: [...carried],
        matches,
        tournamentId: stageId,
      } satisfies TeamMergeStage;
    });

    return { stages } satisfies TeamMergeTransfer;
  }

  async teamReferences(teamId: string) {
    const [participations, matches, prizes] = await Promise.all([
      this.em.count(TournamentParticipant, { team: teamId }),
      this.em.count(Match, { participants: { team: teamId } }),
      this.em.count(TournamentPrize, { team: teamId }),
    ]);

    return { matches, participations, prizes };
  }

  private async repoint(from: string, to: string) {
    const { em } = this;

    await mapSequentially(REPOINT_PARTICIPANT, async (sql) => {
      await em.execute(sql, [to, from]);
    });

    await em.nativeUpdate(Match, { winner: from }, { winner: to });
    await em.nativeUpdate(Match, { forfeitedBy: from }, { forfeitedBy: to });
    await em.nativeUpdate(MatchResult, { participant: from }, { participant: to });
    await em.nativeUpdate(MatchLineupPlayer, { participant: from }, { participant: to });
    await em.nativeUpdate(Tournament, { winner: from }, { winner: to });
    await em.nativeDelete(TournamentParticipant, { id: from });
  }

  private async foldPrizes(from: string, to: string) {
    const { em } = this;

    const prizes = await em.find(
      TournamentPrize,
      { team: { $in: [from, to] } },
      { populate: ["players"] },
    );

    const kept = new Map(
      prizes.filter(({ team }) => team.id === to).map((prize) => [prize.tournament.id, prize]),
    );

    const duplicates = prizes.filter(
      ({ team, tournament }) => team.id === from && kept.has(tournament.id),
    );

    for (const duplicate of duplicates) {
      kept.get(duplicate.tournament.id)?.players.add(duplicate.players.getItems());
    }

    if (duplicates.length > 0) {
      await em.nativeDelete(TournamentPrize, { id: { $in: duplicates.map(({ id }) => id) } });
    }

    await em.nativeUpdate(TournamentPrize, { team: from }, { team: to });
  }
}
