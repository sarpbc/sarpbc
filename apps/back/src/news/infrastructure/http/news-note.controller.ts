import type { NewsNote } from "@sarpbc/types";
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
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { CurrentUserId } from "../../../user/infrastructure/http/decorator/current-user.decorator";
import { RequirePermissions } from "../../../user/infrastructure/http/decorator/require-permissions.decorator";
import { PermissionGuard } from "../../../user/infrastructure/http/user.guard";
import { NewsNoteService } from "../../application/news-note.service";
import { CreateNewsNoteDto, ResolveNewsNoteDto } from "./dto/news-note.dto";
import type { CreateNewsNoteInput, ResolveNewsNoteInput } from "./dto/news-note.dto";

@Controller("news/admin")
@UseGuards(AuthGuard, PermissionGuard)
@RequirePermissions("news.manage")
export class NewsNoteController {
  constructor(private readonly notes: NewsNoteService) {}

  @Get(":slug/notes")
  async list(@Param("slug") slug: string) {
    return { notes: await this.notes.list(slug) } satisfies { notes: NewsNote[] };
  }

  @Post(":slug/notes")
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param("slug") slug: string,
    @CurrentUserId() userId: string,
    @Body({ schema: CreateNewsNoteDto }) dto: CreateNewsNoteInput,
  ) {
    return { note: await this.notes.create(slug, userId, dto) } satisfies { note: NewsNote };
  }

  @Patch("notes/:id")
  async resolve(
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: ResolveNewsNoteDto }) { resolved }: ResolveNewsNoteInput,
  ) {
    return { note: await this.notes.setResolved(id, resolved) } satisfies { note: NewsNote };
  }

  @Delete("notes/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUserId() userId: string) {
    await this.notes.remove(id, userId);
  }
}
