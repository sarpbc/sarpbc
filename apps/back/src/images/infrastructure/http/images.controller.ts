import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import { useLogger } from "evlog/nestjs";
import type { FastifyRequest } from "fastify";
import { ImagesService } from "../../application/images.service";
import { SaveImageDto } from "./dto/save-image.dto";
import type { SaveImageInput } from "./dto/save-image.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@StaffOnly("images.manage")
@Controller("images")
export class ImagesController {
  constructor(private readonly imagesService: ImagesService) {}

  @Post("upload-url")
  async getUploadUrl(@Req() request: FastifyRequest) {
    useLogger().set({ userEmail: request.user?.email, userId: request.user?.id });

    return await this.imagesService.createUploadUrl();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async saveImage(@Body({ schema: SaveImageDto }) dto: SaveImageInput) {
    return await this.imagesService.saveImage(dto.imageId);
  }
}
