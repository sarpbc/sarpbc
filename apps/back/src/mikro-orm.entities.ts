// WARNING: `timestamptz` for instants (createdAt, updatedAt, beginAt, endAt), `date` for calendar-only fields (birthday, contract dates).
import { AirRiddleSchema } from "./game/airriddle/infrastructure/persistence/airriddle.entity";
import { PickemChoiceSchema } from "./game/pickem/infrastructure/persistence/pickem.entity";
import {
  TopicSchema,
  PostSchema,
  PostTranslationSchema,
} from "./forum/infrastructure/persistence/forum.schemas";
import { ReplySchema, ReplyReportSchema } from "./reply/infrastructure/persistence/reply.schemas";
import { ImageSchema } from "./images/infrastructure/persistence/image.entity";
import { NewsArticleSchema } from "./news/infrastructure/persistence/news-article.entity";
import { NewsMentionSchema } from "./news/infrastructure/persistence/news-mention.entity";
import { NewsNoteSchema } from "./news/infrastructure/persistence/news-note.entity";
import { NewsTweetSchema } from "./news/infrastructure/persistence/news-tweet.entity";
import {
  PlayerSchema,
  ContractSchema,
  PlayerPhotoSchema,
  TeamSchema,
  TeamAliasSchema,
} from "./roster/infrastructure/persistence/player.schemas";
import {
  LeagueSchema,
  TournamentEventSchema,
  TournamentSchema,
  TournamentParticipantSchema,
  MatchSchema,
  BracketLinkSchema,
  MatchResultSchema,
} from "./tournament/infrastructure/persistence/tournament.schemas";
import { OnThisDayFactSchema } from "./on-this-day/infrastructure/persistence/on-this-day-fact.entities";
import {
  RankingCategorySchema,
  RankingEventSchema,
  RankingSettingsSchema,
} from "./ranking/infrastructure/persistence/ranking.schemas";
import { PlayerAwardSchema } from "./tournament/infrastructure/persistence/player-award.entities";
import { PandascoreExclusionSchema } from "./tournament/infrastructure/persistence/pandascore-exclusion.entity";
import { TournamentPrizeSchema } from "./tournament/infrastructure/persistence/tournament-prize.entities";
import { MatchLineupPlayerSchema } from "./tournament/infrastructure/persistence/match-lineup.entities";
import { ReplyNotificationSchema } from "./notification/infrastructure/persistence/reply-notification.entity";
import { UserSchema } from "./user/infrastructure/persistence/user.entity";
import {
  AccountSchema,
  SessionSchema,
  VerificationSchema,
} from "./auth/infrastructure/persistence/auth.schemas";
import {
  JwksSchema,
  OauthAccessTokenSchema,
  OauthClientAssertionSchema,
  OauthClientResourceSchema,
  OauthClientSchema,
  OauthConsentSchema,
  OauthRefreshTokenSchema,
  OauthResourceSchema,
} from "./auth/infrastructure/persistence/oauth.schemas";
import { RosterProposalSchema } from "./roster-proposal/infrastructure/persistence/roster-proposal.entity";
import { TwitchStreamerSchema } from "./streamer/infrastructure/persistence/twitch-streamer.entity";
import {
  EventBallchasingGroupSchema,
  MatchGameExclusionSchema,
  MatchGameSchema,
  MatchGamePlayerSchema,
  MatchGameReplaySchema,
  MatchStatsImportSchema,
  PlayerPlatformLinkSchema,
  ReplayAnalysisSchema,
} from "./match-stats/infrastructure/persistence/match-stats.schemas";

export const mikroOrmEntities = [
  UserSchema,
  SessionSchema,
  AccountSchema,
  VerificationSchema,
  JwksSchema,
  OauthClientSchema,
  OauthResourceSchema,
  OauthClientResourceSchema,
  OauthRefreshTokenSchema,
  OauthAccessTokenSchema,
  OauthConsentSchema,
  OauthClientAssertionSchema,
  TeamSchema,
  TeamAliasSchema,
  PlayerSchema,
  ContractSchema,
  PlayerPhotoSchema,
  RosterProposalSchema,
  LeagueSchema,
  TournamentEventSchema,
  TournamentSchema,
  TournamentParticipantSchema,
  MatchSchema,
  BracketLinkSchema,
  MatchResultSchema,
  PandascoreExclusionSchema,
  MatchGameSchema,
  MatchGamePlayerSchema,
  MatchGameReplaySchema,
  MatchGameExclusionSchema,
  MatchStatsImportSchema,
  EventBallchasingGroupSchema,
  PlayerPlatformLinkSchema,
  ReplayAnalysisSchema,
  PlayerAwardSchema,
  TournamentPrizeSchema,
  MatchLineupPlayerSchema,
  OnThisDayFactSchema,
  RankingSettingsSchema,
  RankingCategorySchema,
  RankingEventSchema,
  TopicSchema,
  PostSchema,
  PostTranslationSchema,
  ReplySchema,
  ReplyReportSchema,
  ReplyNotificationSchema,
  NewsArticleSchema,
  NewsMentionSchema,
  NewsNoteSchema,
  NewsTweetSchema,
  PickemChoiceSchema,
  AirRiddleSchema,
  ImageSchema,
  TwitchStreamerSchema,
];
