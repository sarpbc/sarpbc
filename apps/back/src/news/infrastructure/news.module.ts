import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { ReplyModule } from "../../reply/infrastructure/reply.module";
import { ReplyService } from "../../reply/application/reply.service";
import { authorReader } from "../../user/infrastructure/user-persistence";
import { NewsController } from "./http/news.controller";
import { NewsNoteController } from "./http/news-note.controller";
import { NewsService } from "../application/news.service";
import { NewsNoteService } from "../application/news-note.service";
import { MikroNewsNoteStore } from "./persistence/news-note.store";
import { TweetEmbedService } from "../application/tweet-embed.service";
import { TweetSyndicationGateway } from "./tweet-syndication.gateway";
import { TweetImageService } from "../application/tweet-image.service";
import { TwimgImageGateway } from "./twimg-image.gateway";
import { MikroNewsStore } from "./persistence/news.store";
import { transactionalNews } from "./composition";
import { IndexNowService } from "./indexnow.service";

@Module({
  controllers: [NewsController, NewsNoteController],
  exports: [NewsService, NewsNoteService],
  imports: [ReplyModule],
  providers: [
    IndexNowService,
    {
      inject: [EntityManager],
      provide: NewsNoteService,
      useFactory: (em: EntityManager) =>
        new NewsNoteService(new MikroNewsStore(em), authorReader(em), new MikroNewsNoteStore(em)),
    },
    {
      inject: [EntityManager, ReplyService, IndexNowService],
      provide: NewsService,
      useFactory: (em: EntityManager, replies: ReplyService, indexing: IndexNowService) =>
        new NewsService(new MikroNewsStore(em), transactionalNews(em), replies, indexing),
    },
    {
      provide: TweetEmbedService,
      useFactory: () => new TweetEmbedService(new TweetSyndicationGateway()),
    },
    {
      provide: TweetImageService,
      useFactory: () => new TweetImageService(new TwimgImageGateway()),
    },
  ],
})
export class NewsModule {}
