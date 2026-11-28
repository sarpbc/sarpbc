import { z } from "zod";
import { DATA_SOURCE_URL_MAX_LENGTH } from "@sarpbc/utils";
import { isoDateSchema } from "../../../../common/infrastructure/http/dto/iso-date.schema";

export const UpdatePlayerDto = z.strictObject({
  birthday: isoDateSchema.optional(),
  firstName: z.string().optional(),
  imageUrl: z.string().optional(),
  lastName: z.string().optional(),
  name: z.string().optional(),
  nationality: z.string().optional(),
  slug: z.string().optional(),
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().optional(),
  teamId: z.uuid().nullable().optional(),
});

export type UpdatePlayerInput = z.infer<typeof UpdatePlayerDto>;
