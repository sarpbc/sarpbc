import type { TrackedStreamer } from "@sarpbc/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import type { TrackedStreamer as TrackedStreamerRecord } from "../../domain/tracked-streamer";
import { StreamerService } from "../../application/streamer.service";
import { CreateStreamerDto } from "./dto/create-streamer.dto";
import type { CreateStreamerInput } from "./dto/create-streamer.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const mapTrackedStreamer = (streamer: TrackedStreamerRecord) =>
  ({
    createdAt: streamer.createdAt.toISOString(),
    displayName: streamer.displayName,
    id: streamer.id,
    login: streamer.login,
  }) satisfies TrackedStreamer;

@Controller("streamers")
export class StreamerController {
  constructor(private readonly streamerService: StreamerService) {}

  @Get("live")
  @Header("Cache-Control", "public, max-age=60")
  async listLive() {
    const streamers = await this.streamerService.listLive();

    return { streamers };
  }

  @StaffOnly("streamers.manage")
  @Get()
  async list() {
    const streamers = await this.streamerService.list();

    return { streamers: streamers.map(mapTrackedStreamer) } satisfies {
      streamers: TrackedStreamer[];
    };
  }

  @StaffOnly("streamers.manage")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body({ schema: CreateStreamerDto }) dto: CreateStreamerInput) {
    return mapTrackedStreamer(
      await this.streamerService.add(dto.login, dto.displayName),
    ) satisfies TrackedStreamer;
  }

  @StaffOnly("streamers.manage")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    await this.streamerService.remove(id);
  }
}
