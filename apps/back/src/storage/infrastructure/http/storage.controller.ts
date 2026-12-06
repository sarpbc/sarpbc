import type { R2UploadResponse } from "@sarpbc/types";
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseInterceptors,
} from "@nestjs/common";
import { IMAGE_CONTENT_TYPES, MAX_IMAGE_BYTES, MAX_IMAGE_MEGABYTES } from "@sarpbc/utils";
import { useLogger } from "evlog/nestjs";
import type { FastifyRequest } from "fastify";
import { MultipartInterceptor } from "../../../common/infrastructure/http/multipart.interceptor";
import { R2UploadDto, R2UploadUrlDto } from "./dto/r2-upload-url.dto";
import type { R2UploadInput, R2UploadUrlInput } from "./dto/r2-upload-url.dto";
import { StorageService } from "../../application/storage.service";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const IMAGE_FILE_TYPE = new RegExp(`^(${IMAGE_CONTENT_TYPES.join("|")})$`, "u");

@StaffOnly("images.manage")
@Controller("storage/r2")
export class StorageController {
  constructor(private readonly r2Service: StorageService) {}

  @Post("upload-url")
  async createUploadUrl(@Body({ schema: R2UploadUrlDto }) dto: R2UploadUrlInput) {
    return await this.r2Service.createImageUploadUrl(dto.contentType, dto.target);
  }

  @Post("upload")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    MultipartInterceptor({
      fileType: IMAGE_FILE_TYPE,
      maxFileSize: MAX_IMAGE_BYTES,
      tooLarge: `Image must be ${MAX_IMAGE_MEGABYTES} MB or smaller. Compress the JPEG or pick another file.`,
      unreadable: `The image could not be read. Try a JPEG, PNG, WebP, or GIF under ${MAX_IMAGE_MEGABYTES} MB.`,
    }),
  )
  async uploadImage(
    @Req() request: FastifyRequest,
    @Body({ schema: R2UploadDto }) dto: R2UploadInput,
  ) {
    const file = request.storedFiles?.file?.[0];

    if (!file) {
      throw new BadRequestException("Choose an image file to upload.");
    }

    useLogger().set({
      upload: {
        articleSlug: dto.articleSlug,
        articleTitle: dto.articleTitle,
        imageFilename: file.filename,
        imageSize: file.size,
        target: dto.target,
        userEmail: request.user?.email,
        userId: request.user?.id,
      },
    });

    return (await this.r2Service.uploadImage(
      file.buffer,
      file.mimetype,
      dto.target,
    )) satisfies R2UploadResponse;
  }
}
