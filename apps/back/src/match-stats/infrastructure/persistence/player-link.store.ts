import { EntityManager, QueryOrder } from "@mikro-orm/postgresql";
import type { FilterQuery } from "@mikro-orm/postgresql";
import type { StatsPlayerAccount, StatsRoster } from "@sarpbc/types";
import { TournamentParticipant } from "../../../tournament/infrastructure/competition-persistence";
import type { MatchScope, PlayerLink, PlayerLinkStore } from "../../application/ports";
import type { MatchGame } from "./match-game.entity";
import { MatchGamePlayer } from "./match-game-player.entity";
import { PlayerPlatformLink } from "./player-platform-link.entity";
import { nameOf } from "./participant-name";

export const toLink = (row: PlayerPlatformLink) => ({
  platform: row.platform,
  platformId: row.platformId,
  playerId: row.player.id,
});

export class MikroOrmPlayerLinkStore implements PlayerLinkStore {
  constructor(private readonly em: EntityManager) {}

  async accounts(tournamentId: string) {
    const rows = await this.em.find(
      MatchGamePlayer,
      { platformId: { $ne: null }, replay: { game: { match: { tournament: tournamentId } } } },
      {
        orderBy: { replay: { playedAt: QueryOrder.DESC_NULLS_LAST } },
        populate: [
          "player",
          "replay.game.blueParticipant.team",
          "replay.game.blueParticipant.players",
          "replay.game.orangeParticipant.team",
          "replay.game.orangeParticipant.players",
        ],
      },
    );

    const accounts = new Map<string, StatsPlayerAccount>();
    const games = new Map<string, Set<string>>();

    for (const row of rows) {
      const { platformId } = row;
      const { game } = row.replay;

      if (platformId === null) {
        continue;
      }

      const key = JSON.stringify([row.platform, platformId]);
      const played = games.get(key) ?? new Set<string>();
      played.add(game.id);
      games.set(key, played);
      const known = accounts.get(key);

      if (known) {
        known.games = played.size;
        continue;
      }

      const participant = row.side === "blue" ? game.blueParticipant : game.orangeParticipant;

      accounts.set(key, {
        games: 1,
        name: row.name,
        platform: row.platform,
        platformId,
        player: row.player ? { id: row.player.id, name: row.player.name } : null,
        team: { name: nameOf(participant), participantId: participant.id },
      });
    }

    return [...accounts.values()].toSorted(
      (a, b) => a.team.name.localeCompare(b.team.name) || a.name.localeCompare(b.name),
    ) satisfies StatsPlayerAccount[];
  }

  async rosters(tournamentId: string) {
    const participants = await this.em.find(
      TournamentParticipant,
      { tournament: tournamentId },
      { populate: ["team", "players"] },
    );

    return participants
      .map((participant) => ({
        participantId: participant.id,
        players: participant.players
          .getItems()
          .map(({ id, name }) => ({ id, name }))
          .toSorted((a, b) => a.name.localeCompare(b.name)),
        teamName: nameOf(participant),
      }))
      .toSorted((a, b) => a.teamName.localeCompare(b.teamName)) satisfies StatsRoster[];
  }

  async onTournamentRoster(tournamentId: string, playerId: string) {
    return (
      (await this.em.count(TournamentParticipant, {
        players: playerId,
        tournament: tournamentId,
      })) > 0
    );
  }

  async link({ playerId, ...account }: PlayerLink) {
    return await this.em.transactional(async (em) => {
      const previous = await em.findOne(PlayerPlatformLink, account);
      const replaced = previous ? [previous.player.id] : [];

      await em.upsert(
        PlayerPlatformLink,
        { ...account, player: playerId },
        {
          onConflictAction: "merge",
          onConflictFields: ["platform", "platformId"],
          onConflictMergeFields: ["player"],
        },
      );

      return await em.nativeUpdate(
        MatchGamePlayer,
        { ...account, $or: [{ player: null }, { player: { $in: replaced } }] },
        { player: playerId },
      );
    });
  }

  async linkInMatch(
    tournamentId: string,
    { playerId, ...account }: PlayerLink,
    { matchId, gameNumber }: MatchScope,
  ) {
    const game: FilterQuery<MatchGame> = { match: { id: matchId, tournament: tournamentId } };

    if (gameNumber !== undefined) {
      game.number = gameNumber;
    }

    const rows = await this.em.find(
      MatchGamePlayer,
      { ...account, replay: { game } },
      { fields: ["id"] },
    );

    if (rows.length === 0) {
      return 0;
    }

    return await this.em.nativeUpdate(
      MatchGamePlayer,
      { id: { $in: rows.map(({ id }) => id) } },
      { player: playerId },
    );
  }
}
