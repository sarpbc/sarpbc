import type { StaffTimelineEntry } from "@sarpbc/types";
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
} from "@nestjs/common";
import { TimelineService } from "../../application/timeline.service";
import { TimelineEntryDto } from "./dto/timeline.dto";
import type { TimelineEntryDtoInput } from "./dto/timeline.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("timeline-entries")
@StaffOnly("tournaments.manage")
export class TimelineEntryController {
  constructor(private readonly timeline: TimelineService) {}

  @Get()
  async list() {
    return { entries: await this.timeline.list() } satisfies { entries: StaffTimelineEntry[] };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body({ schema: TimelineEntryDto }) dto: TimelineEntryDtoInput) {
    return { entry: await this.timeline.create(dto) } satisfies { entry: StaffTimelineEntry };
  }

  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: TimelineEntryDto }) dto: TimelineEntryDtoInput,
  ) {
    return { entry: await this.timeline.update(id, dto) } satisfies { entry: StaffTimelineEntry };
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    await this.timeline.remove(id);
  }
}
