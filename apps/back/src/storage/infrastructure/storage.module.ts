import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { createLogger } from "evlog";
import { R2Service } from "./r2.service";
import { StorageController } from "./http/storage.controller";
import { StorageService } from "../application/storage.service";
import { construct } from "../../common/infrastructure/construct";

@Module({
  controllers: [StorageController],
  exports: [R2Service],
  imports: [ConfigModule],
  providers: [
    {
      inject: [ConfigService],
      provide: R2Service,
      useFactory: (config: ConfigService) => new R2Service(config, createLogger),
    },
    construct(StorageService, [R2Service]),
  ],
})
export class StorageModule {}
