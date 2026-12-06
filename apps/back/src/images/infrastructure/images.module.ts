import { Module } from "@nestjs/common";
import { MikroOrmModule } from "@mikro-orm/nestjs";
import { ConfigModule } from "@nestjs/config";
import { Image } from "./persistence/image.entity";
import { ImagesController } from "./http/images.controller";
import { ImagesService } from "../application/images.service";
import { CloudflareImagesGateway } from "./cloudflare-images.gateway";
import { ImageRepository } from "./persistence/images.repository";
import { construct } from "../../common/infrastructure/construct";

@Module({
  controllers: [ImagesController],
  imports: [MikroOrmModule.forFeature([Image]), ConfigModule],
  providers: [
    CloudflareImagesGateway,
    ImageRepository,
    construct(ImagesService, [ImageRepository, CloudflareImagesGateway]),
  ],
})
export class ImagesModule {}
