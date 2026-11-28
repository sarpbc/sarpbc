import { z } from "zod";
import { DATA_SOURCE_URL_MAX_LENGTH } from "@sarpbc/utils";

export const SetSourceDto = z.strictObject({
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable(),
});

export type SetSourceInput = z.infer<typeof SetSourceDto>;
