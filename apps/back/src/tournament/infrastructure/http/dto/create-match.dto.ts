import { z } from "zod";
import { isoDateSchema } from "../../../../common/infrastructure/http/dto/iso-date.schema";
import { BRACKET_SLOTS, EMPTY_BRACKET_SIZES } from "@sarpbc/types";
import { DATA_SOURCE_URL_MAX_LENGTH } from "@sarpbc/utils";
import { MAX_INCOMING_BRACKET_LINKS } from "../../../domain/bracket";

export const bracketLinksSchema = z
  .array(
    z.strictObject({
      previousMatchId: z.string().min(1),
      slot: z.literal(BRACKET_SLOTS).optional(),
      type: z.enum(["winner", "loser"]),
    }),
  )
  .max(MAX_INCOMING_BRACKET_LINKS);

export const matchSidesSchema = z.array(z.string().min(1).nullable()).max(BRACKET_SLOTS.length);

export const CreateMatchDto = z.strictObject({
  beginAt: isoDateSchema.optional(),
  endAt: isoDateSchema.optional(),
  name: z.string(),
  numberOfGames: z.number().optional(),
  participantIds: matchSidesSchema,
  previousMatches: bracketLinksSchema.optional(),
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().optional(),
  status: z.string().optional(),
});

export type CreateMatchInput = z.infer<typeof CreateMatchDto>;

export const SetMatchForfeitDto = z.strictObject({ participantId: z.string().min(1).nullable() });

export type SetMatchForfeitInput = z.infer<typeof SetMatchForfeitDto>;

export const SetMatchWinnerDto = z.strictObject({ winnerId: z.string() });

export type SetMatchWinnerInput = z.infer<typeof SetMatchWinnerDto>;

export const UpdateMatchDto = z
  .strictObject({
    beginAt: isoDateSchema.nullable().optional(),
    endAt: isoDateSchema.nullable().optional(),
    name: z.string().trim().min(1).optional(),
    numberOfGames: z.number().int().min(1).max(9).nullable().optional(),
    results: z
      .array(z.strictObject({ participantId: z.string().min(1), score: z.number().int().min(0) }))
      .length(2)
      .refine(
        ([first, second]) => first?.participantId !== second?.participantId,
        "Each side needs its own participant",
      )
      .optional(),
    sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().optional(),
    status: z.enum(["not_started", "running", "finished"]).optional(),
  })
  .refine((fields) => Object.values(fields).some((value) => value !== undefined), "Give a change")
  .refine(
    ({ results, status }) =>
      status !== "finished" || results === undefined || results[0]?.score !== results[1]?.score,
    "A finished match needs a winner",
  );

export type UpdateMatchBody = z.infer<typeof UpdateMatchDto>;

const MatchVodLinkDto = z.strictObject({
  language: z.string().min(1).max(8),
  source: z.enum(["twitch", "youtube"]).optional(),
  url: z.string().min(1).max(2048),
});

export const SetMatchVodsDto = z.strictObject({
  vods: z.array(MatchVodLinkDto.extend({ game: z.number().int().min(1) })).max(100),
});

export type SetMatchVodsInput = z.infer<typeof SetMatchVodsDto>;

export const SetMatchBracketDto = z.strictObject({
  participantIds: matchSidesSchema,
  previousMatches: bracketLinksSchema,
  sourceUrl: z.string().max(DATA_SOURCE_URL_MAX_LENGTH).nullable().optional(),
});

export type SetMatchBracketInput = z.infer<typeof SetMatchBracketDto>;

export const emptyBracketTeamsSchema = z.literal(EMPTY_BRACKET_SIZES);

export const CreateEmptyBracketDto = z.strictObject({
  numberOfGames: z.number().int().min(1).max(9).optional(),
  teams: emptyBracketTeamsSchema,
});

export type CreateEmptyBracketInput = z.infer<typeof CreateEmptyBracketDto>;
