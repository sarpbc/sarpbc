import { z } from "zod";
import { NEWS_TYPES } from "@sarpbc/types";
import { PaginationQueryDto } from "../../../../common/infrastructure/http/dto/pagination-query.dto";

const newsLocale = z.string().max(16).optional();
export const NewsLocaleQueryDto = z.strictObject({ locale: newsLocale });

export type NewsLocaleQueryInput = z.infer<typeof NewsLocaleQueryDto>;

export const NewsListQueryDto = PaginationQueryDto.extend({
  locale: newsLocale,
  type: z.enum(NEWS_TYPES).optional(),
});

export type NewsListQueryInput = z.infer<typeof NewsListQueryDto>;

export const NewsAdminListQueryDto = PaginationQueryDto.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["draft", "published"]).optional(),
  type: z.enum(NEWS_TYPES).optional(),
});

export type NewsAdminListQueryInput = z.infer<typeof NewsAdminListQueryDto>;
