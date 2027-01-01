import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { UpdateNewsArticleDto } from "./dto/update-news-article.dto";
import type { UpdateNewsArticleInput } from "./dto/update-news-article.dto";
import {
  NewsAdminListQueryDto,
  NewsListQueryDto,
  NewsLocaleQueryDto,
} from "./dto/news-locale-query.dto";
import type {
  NewsAdminListQueryInput,
  NewsListQueryInput,
  NewsLocaleQueryInput,
} from "./dto/news-locale-query.dto";
import { NEWS_MENTION_KINDS, parseLocale } from "@sarpbc/utils";
import type { NewsMentionKind } from "@sarpbc/utils";
import { NewsService } from "../../application/news.service";
import { CreateNewsArticleDto } from "./dto/create-news-article.dto";
import type { CreateNewsArticleInput } from "./dto/create-news-article.dto";
import { TweetEmbedQueryDto } from "./dto/tweet-embed-query.dto";
import type { TweetEmbedQueryInput } from "./dto/tweet-embed-query.dto";
import { TweetEmbedService } from "../../application/tweet-embed.service";

import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { CurrentUserId } from "../../../user/infrastructure/http/decorator/current-user.decorator";
import { ReplyService } from "../../../reply/application/reply.service";
import { ReplyContentDto } from "../../../reply/infrastructure/http/dto/create-reply.dto";
import type { ReplyContentInput } from "../../../reply/infrastructure/http/dto/create-reply.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const mentionFilter = (slugs: Partial<Record<NewsMentionKind, string>>) => {
  const kind = NEWS_MENTION_KINDS.find((candidate) => slugs[candidate] !== undefined);
  const slug = kind === undefined ? undefined : slugs[kind];

  return kind === undefined || slug === undefined ? undefined : { kind, slug };
};

@Controller("news")
export class NewsController {
  constructor(
    private readonly newsService: NewsService,
    private readonly replyService: ReplyService,
    private readonly tweetEmbedService: TweetEmbedService,
  ) {}

  @StaffOnly("news.manage")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUserId() userId: string,
    @Body({ schema: CreateNewsArticleDto }) createNewsArticleDto: CreateNewsArticleInput,
  ) {
    return await this.newsService.create(createNewsArticleDto, userId);
  }

  @Get()
  async findAll(
    @Query({ schema: NewsListQueryDto })
    { page, limit, locale, type, player, team, tournament }: NewsListQueryInput,
  ) {
    return await this.newsService.findAllPublishedArticle(page, limit, parseLocale(locale), {
      mention: mentionFilter({ player, team, tournament }),
      type,
    });
  }

  @Get("embed/tweet")
  async embedTweet(@Query({ schema: TweetEmbedQueryDto }) { url }: TweetEmbedQueryInput) {
    return await this.tweetEmbedService.find(url);
  }

  @StaffOnly("news.manage")
  @Post("embed/tweet")
  async captureTweet(@Body({ schema: TweetEmbedQueryDto }) { url }: TweetEmbedQueryInput) {
    return await this.tweetEmbedService.capture(url);
  }

  @Get("weeks/:week")
  async findWeek(
    @Param("week") week: string,
    @Query({ schema: NewsLocaleQueryDto }) { locale }: NewsLocaleQueryInput,
  ) {
    return await this.newsService.findPublishedShortsByWeek(week, parseLocale(locale));
  }

  @StaffOnly("news.manage")
  @Get("admin")
  async findAllAdmin(
    @Query({ schema: NewsAdminListQueryDto })
    { page, limit, search, status, type }: NewsAdminListQueryInput,
  ) {
    return await this.newsService.findAll(page, limit, {
      isDraft: status === undefined ? undefined : status === "draft",
      search: search === "" ? undefined : search,
      type,
    });
  }

  @Get(":slug")
  async findOne(
    @Param("slug") slug: string,
    @Query({ schema: NewsLocaleQueryDto }) { locale }: NewsLocaleQueryInput,
  ) {
    return await this.newsService.findOneBySlug(slug, parseLocale(locale));
  }

  @Get(":slug/related")
  async findRelated(
    @Param("slug") slug: string,
    @Query({ schema: NewsLocaleQueryDto }) { locale }: NewsLocaleQueryInput,
  ) {
    return await this.newsService.findRelated(slug, parseLocale(locale));
  }

  @StaffOnly("news.manage")
  @Get("admin/:slug")
  async findOneAdmin(@Param("slug") slug: string) {
    return await this.newsService.findOneAdminBySlug(slug);
  }

  @StaffOnly("news.manage")
  @Patch(":slug")
  async update(
    @Param("slug") slug: string,
    @Body({ schema: UpdateNewsArticleDto }) dto: UpdateNewsArticleInput,
  ) {
    return await this.newsService.update(slug, dto);
  }

  @StaffOnly("news.manage")
  @Patch(":slug/publish")
  @HttpCode(HttpStatus.NO_CONTENT)
  async publish(@Param("slug") slug: string) {
    await this.newsService.setDraftStatus(slug, false);
  }

  @StaffOnly("news.manage")
  @Patch(":slug/unpublish")
  @HttpCode(HttpStatus.NO_CONTENT)
  async unpublish(@Param("slug") slug: string) {
    await this.newsService.setDraftStatus(slug, true);
  }

  @StaffOnly("news.manage")
  @Delete(":slug")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("slug") slug: string) {
    await this.newsService.delete(slug);
  }

  @UseGuards(AuthGuard)
  @Post(":slug/replies")
  async createReply(
    @Param("slug") slug: string,
    @CurrentUserId() userId: string,
    @Body({ schema: ReplyContentDto }) dto: ReplyContentInput,
  ) {
    const articleId = await this.newsService.findArticleIdBySlug(slug);

    const reply = await this.replyService.create(userId, {
      ...dto,
      newsArticleId: articleId,
    });

    return { reply };
  }
}
