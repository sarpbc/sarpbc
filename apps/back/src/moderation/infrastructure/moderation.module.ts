import { Module } from "@nestjs/common";
import { ReplyModule } from "../../reply/infrastructure/reply.module";
import { ReplyService } from "../../reply/application/reply.service";
import { ModerationController } from "./http/moderation.controller";
import { ModerationService } from "../application/moderation.service";
import { construct } from "../../common/infrastructure/construct";

@Module({
  controllers: [ModerationController],
  imports: [ReplyModule],
  providers: [construct(ModerationService, [ReplyService])],
})
export class ModerationModule {}
