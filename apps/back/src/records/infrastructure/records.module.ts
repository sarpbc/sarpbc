import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { construct } from "../../common/infrastructure/construct";
import { RedisModule } from "../../infrastructure/redis/redis.module";
import { RedisService } from "../../infrastructure/redis/redis.service";
import { RecordBookService } from "../application/record-book.service";
import { CachedRecordBookRead } from "./cache/cached-record-book.read";
import { RecordBookController } from "./http/record-book.controller";
import { RecordQueries } from "./persistence/record.queries";

@Module({
  controllers: [RecordBookController],
  exports: [RecordBookService],
  imports: [RedisModule],
  providers: [
    construct(CachedRecordBookRead, [RecordBookService, RedisService]),
    {
      inject: [EntityManager],
      provide: RecordBookService,
      useFactory: (em: EntityManager) => new RecordBookService(new RecordQueries(em)),
    },
  ],
})
export class RecordsModule {}
