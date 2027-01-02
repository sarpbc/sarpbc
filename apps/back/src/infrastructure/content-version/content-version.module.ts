import { Module } from "@nestjs/common";
import { ContentVersionController } from "./content-version.controller";
import { ContentVersionReader } from "./content-version.reader";

@Module({
  controllers: [ContentVersionController],
  exports: [ContentVersionReader],
  providers: [ContentVersionReader],
})
export class ContentVersionModule {}
