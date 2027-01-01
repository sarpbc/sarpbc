import type { RankingCategory, RankingEvent, RankingSettings } from "@sarpbc/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";
import { RankingWeightsService } from "../../application/ranking-weights.service";
import { RankingService } from "../../application/ranking.service";
import { CachedRankingRead } from "../cache/cached-ranking.read";
import { RankingCategoryDto, RankingEventCategoryDto, RankingSettingsDto } from "./dto/ranking.dto";
import type {
  RankingCategoryBody,
  RankingEventCategoryBody,
  RankingSettingsBody,
} from "./dto/ranking.dto";

@Controller("ranking-weights")
@StaffOnly("tournaments.manage")
export class RankingWeightsController {
  constructor(
    private readonly weights: RankingWeightsService,
    private readonly rankings: RankingService,
    private readonly cached: CachedRankingRead,
  ) {}

  @Get("settings")
  async settings() {
    return { settings: await this.weights.settings() } satisfies { settings: RankingSettings };
  }

  @Put("settings")
  async updateSettings(@Body({ schema: RankingSettingsDto }) dto: RankingSettingsBody) {
    const settings = await this.weights.updateSettings(dto);
    await this.cached.invalidate();

    return { settings } satisfies { settings: RankingSettings };
  }

  @Get("categories")
  async categories() {
    return { categories: await this.weights.categories() } satisfies {
      categories: RankingCategory[];
    };
  }

  @Post("categories")
  @HttpCode(HttpStatus.CREATED)
  async createCategory(@Body({ schema: RankingCategoryDto }) dto: RankingCategoryBody) {
    const category = await this.weights.createCategory(dto);
    await this.cached.invalidate();

    return { category } satisfies { category: RankingCategory };
  }

  @Patch("categories/:id")
  async updateCategory(
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: RankingCategoryDto }) dto: RankingCategoryBody,
  ) {
    const category = await this.weights.updateCategory(id, dto);
    await this.cached.invalidate();

    return { category } satisfies { category: RankingCategory };
  }

  @Delete("categories/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeCategory(@Param("id", ParseUUIDPipe) id: string) {
    await this.weights.removeCategory(id);
    await this.cached.invalidate();
  }

  @Get("events")
  async events() {
    return { events: await this.rankings.events() } satisfies { events: RankingEvent[] };
  }

  @Put("events/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async classifyEvent(
    @Param("id") id: string,
    @Body({ schema: RankingEventCategoryDto }) { categoryId }: RankingEventCategoryBody,
  ) {
    await this.weights.classifyEvent(id, categoryId);
    await this.cached.invalidate();
  }
}
