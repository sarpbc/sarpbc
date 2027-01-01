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
import { FxTwitterTweetSource } from "./fxtwitter-tweet.source";
import { TwimgImageCopier } from "./twimg-image.copier";
import { MikroNewsTweetStore } from "./persistence/news-tweet.store";
import { NewsTweetBackfill } from "./news-tweet.backfill";
import { NewsMentionBackfill } from "./news-mention.backfill";
import { R2Service } from "../../storage/infrastructure/r2.service";
import { StorageModule } from "../../storage/infrastructure/storage.module";
import { MikroNewsStore } from "./persistence/news.store";
import { transactionalNews } from "./composition";
import { IndexNowModule } from "../../infrastructure/indexnow/indexnow.module";
import { IndexNowService } from "../../infrastructure/indexnow/indexnow.service";
import { NewsIndexNow } from "./news-indexnow";

@Module({
  controllers: [NewsController, NewsNoteController],
  exports: [NewsService, NewsNoteService],
  imports: [ReplyModule, StorageModule, IndexNowModule],
  providers: [
    NewsTweetBackfill,
    NewsMentionBackfill,
    {
      inject: [EntityManager],
      provide: NewsNoteService,
      useFactory: (em: EntityManager) =>
        new NewsNoteService(new MikroNewsStore(em), authorReader(em), new MikroNewsNoteStore(em)),
    },
    {
      inject: [EntityManager, ReplyService, IndexNowService, TweetEmbedService],
      provide: NewsService,
      useFactory: (
        em: EntityManager,
        replies: ReplyService,
        indexNow: IndexNowService,
        tweets: TweetEmbedService,
      ) =>
        new NewsService(
          new MikroNewsStore(em),
          transactionalNews(em),
          replies,
          new NewsIndexNow(indexNow),
          tweets,
        ),
    },
    {
      inject: [EntityManager, R2Service],
      provide: TweetEmbedService,
      useFactory: (em: EntityManager, storage: R2Service) =>
        new TweetEmbedService(
          new FxTwitterTweetSource(),
          new TwimgImageCopier(storage),
          new MikroNewsTweetStore(em),
        ),
    },
  ],
})
export class NewsModule {}
