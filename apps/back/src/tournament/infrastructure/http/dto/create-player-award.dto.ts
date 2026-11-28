import { z } from "zod";
import { PLAYER_AWARD_TYPES } from "@sarpbc/types";
import { DATA_SOURCE_URL_MAX_LENGTH } from "@sarpbc/utils";

export const CreatePlayerAwardDto = z.strictObject({
  awardType: z.enum(PLAYER_AWARD_TYPES),
  participantId: z.uuid(),
  playerId: z.uuid(),
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().default(null),
});

export type CreatePlayerAwardInput = z.infer<typeof CreatePlayerAwardDto>;
