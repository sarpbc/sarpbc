import { z } from "zod";
import { NEWS_TYPES } from "@sarpbc/types";
import { NEWS_TEXT_MAX_LENGTH } from "../../../domain/news-limits";
import { PaginationQueryDto } from "../../../../common/infrastructure/http/dto/pagination-query.dto";

const newsLocale = z.string().max(16).optional();
export const NewsLocaleQueryDto = z.strictObject({ locale: newsLocale });

export type NewsLocaleQueryInput = z.infer<typeof NewsLocaleQueryDto>;

const mentionSlug = z.string().trim().min(1).max(NEWS_TEXT_MAX_LENGTH).optional();

export const NewsListQueryDto = PaginationQueryDto.extend({
  locale: newsLocale,
  player: mentionSlug,
  team: mentionSlug,
  tournament: mentionSlug,
  type: z.enum(NEWS_TYPES).optional(),
}).refine(
  ({ player, team, tournament }) =>
    [player, team, tournament].filter((slug) => slug !== undefined).length <= 1,
  { error: "Filter by one of player, team or tournament." },
);

export type NewsListQueryInput = z.infer<typeof NewsListQueryDto>;

export const NewsAdminListQueryDto = PaginationQueryDto.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["draft", "published"]).optional(),
  type: z.enum(NEWS_TYPES).optional(),
});

export type NewsAdminListQueryInput = z.infer<typeof NewsAdminListQueryDto>;
