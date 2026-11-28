import { z } from "zod";
import { DATA_SOURCE_URL_MAX_LENGTH } from "@sarpbc/utils";

export const UpdateTeamDto = z.strictObject({
  darkModeImageUrl: z.string().optional(),
  imageUrl: z.string().optional(),
  location: z.string().optional(),
  name: z.string().optional(),
  national: z.boolean().optional(),
  slug: z.string().optional(),
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().optional(),
});

export type UpdateTeamInput = z.infer<typeof UpdateTeamDto>;
