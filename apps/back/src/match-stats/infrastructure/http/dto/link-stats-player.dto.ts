import { z } from "zod";
import { InvalidInputError } from "../../../../common/domain/errors/invalid-input-error";
import type { MatchScope } from "../../../application/ports";

export const linkStatsPlayerFields = {
  gameNumber: z.number().int().min(1).optional(),
  matchId: z.uuid().optional(),
  platform: z.string().trim().min(1).max(50),
  platformId: z.string().trim().min(1).max(200),
  playerId: z.uuid(),
};

export const LinkStatsPlayerDto = z.strictObject(linkStatsPlayerFields);

export type LinkStatsPlayerInput = z.infer<typeof LinkStatsPlayerDto>;

export const splitLinkInput = ({ matchId, gameNumber, ...link }: LinkStatsPlayerInput) => {
  if (matchId === undefined && gameNumber !== undefined) {
    throw new InvalidInputError({
      code: "game_without_match",
      message: "A game number needs the match it belongs to. Add its matchId.",
    });
  }

  const scope: MatchScope | undefined = matchId === undefined ? undefined : { gameNumber, matchId };

  return { link, scope };
};
