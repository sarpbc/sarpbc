import { Module } from "@nestjs/common";
import { IndexNowService } from "./indexnow.service";

@Module({
  exports: [IndexNowService],
  providers: [IndexNowService],
})
export class IndexNowModule {}
