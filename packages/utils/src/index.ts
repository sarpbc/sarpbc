export {
  getApiErrorStatus,
  getApiErrorBody,
  getApiErrorMessage,
  getApiErrorCode,
} from "./api-error";

export {
  NEWS_SEO_DESCRIPTION_MAX_LENGTH,
  excerptFromNewsContent,
  newsContentToPlainText,
} from "./news-content";

export { readingTimeMinutes } from "./news-reading-time";

export { INDEXNOW_KEY_PATTERN } from "./indexnow";

export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination";

export {
  TRACKED_STREAMER_NAME_MAX_LENGTH,
  TWITCH_LOGIN_MAX_LENGTH,
  TWITCH_LOGIN_PATTERN,
  twitchChannelUrl,
} from "./twitch";

export { endOfIsoDayIn, isoDay } from "./iso-day";

export { isoWeekIdFromDate, isoWeekUtcRange, parseIsoWeekId } from "./iso-week";

export {
  newsEntityTagStart,
  parseNewsEntityTag,
  serializeNewsEntityTag,
  type NewsEntityTagKind,
} from "./news-entity-tag";

export {
  NEWS_MATCH_BLOCK_DEFAULT_LIMIT,
  NEWS_MATCH_BLOCK_MAX_MATCHES,
  NEWS_MATCH_BLOCKS_PER_REQUEST,
  extractNewsMatchBlocks,
  findInvalidNewsMatchTags,
  newsMatchBlockFromAttrs,
  newsMatchBlockKey,
  newsMatchBlockToAttrs,
  newsMatchTagStart,
  parseNewsMatchBlockKey,
  parseNewsMatchTag,
  serializeNewsMatchTag,
  type NewsMatchBlockAttrs,
  type NewsMatchBlockKind,
} from "./news-match-block";

export {
  newsTweetTagStart,
  newsTweetUrls,
  parseNewsTweetTag,
  parseTweetUrl,
  serializeNewsTweetTag,
  type ParsedTweetUrl,
  type TweetEmbed,
} from "./news-tweet-tag";

export {
  ACTIVE_ROSTER_LIMIT,
  isStaffContractRole,
  selectActiveRosterPlayers,
  selectTeamStaff,
} from "./team-roster";

export { resolveThemedLogoUrl, type ThemedLogo } from "./themed-logo";

export {
  LANGUAGE_CODE_LENGTH,
  MAX_VODS_PER_GAME,
  maxVodGame,
  isIso6391Code,
  parseMatchVodUrl,
  type MatchVodUrlError,
} from "./match-vod";

export {
  MAX_STREAMS,
  STREAM_CHANNEL_MAX_LENGTH,
  orderStreams,
  parseStreamUrl,
  type StreamUrlError,
} from "./stream";

export {
  TEAM_ALIAS_NAME_MAX_LENGTH,
  TEAM_ALIAS_URL_MAX_LENGTH,
  parseTeamAlias,
  teamAliasInForce,
  teamAliasesOverlap,
  type TeamAliasError,
} from "./team-alias";

export {
  CURRENCY_CODE_LENGTH,
  MAX_PRIZE_AMOUNT,
  MAX_PRIZE_ENTRIES,
  MAX_PRIZE_PLAYERS,
  MIN_PRIZE_AMOUNT,
  MIN_PRIZE_PLACEMENT,
  currencyFractionDigits,
  isIso4217Code,
} from "./prize";

export { MAX_LINEUP_PLAYERS } from "./lineup";

export {
  ROSTER_PROPOSAL_PERMISSIONS,
  canModerateComments,
  hasPermission,
  isStaffUser,
  requiredPermission,
} from "./staff";

export {
  allocateSlug,
  eventSlug,
  forumPostSlug,
  isKnownTeamName,
  isPlayerSlug,
  matchSlug,
  PLAYER_SLUG_PATTERN,
  stageSlug,
  toSlug,
} from "./entity-slug";

export {
  countryPath,
  forumPostPath,
  localizedPath,
  matchPath,
  NEWS_INDEX_PATH,
  newsIndexPath,
  newsPath,
  newsWeekPath,
  playerPath,
  stageMatchesPath,
  playerStatsPath,
  stageStatsPath,
  staffPath,
  teamPath,
  teamRosterPath,
  tournamentEventPath,
  tournamentStagePath,
  unlocalizedPath,
} from "./entity-path";

export {
  CONTENT_LOCALES,
  contentLocale,
  parseLocale,
  UI_LOCALES,
  uiLocale,
  type ContentLocale,
  type UiLocale,
} from "./locale";

export { hasFrenchTranslation, localizedNewsFields } from "./news-locale";

export {
  IMAGE_CONTENT_TYPES,
  IMAGE_CONTENT_TYPE_ALIASES,
  IMAGE_FILE_EXTENSIONS,
  IMAGE_UPLOAD_TARGETS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_MEGABYTES,
  canonicalImageContentType,
  parseR2UploadResponse,
  type ImageContentType,
  type ImageUploadTarget,
} from "./image-upload";

export {
  isMatchFinished,
  isMatchLive,
  isMatchStarted,
  MATCH_LIVE_WINDOW_MS,
  winnerFromResults,
  type MatchLifecycle,
} from "./match-lifecycle";

export { distinctStageName, tournamentStageLabel } from "./tournament-label";

export { INTERNAL_API_HEADER, INTERNAL_CLIENT_HEADER, resolveApiBase } from "./internal-api";

export {
  TEAM_SIZE_BY_FORMAT,
  participantLogo,
  participantName,
  type NamedParticipant,
} from "./tournament-format";

export {
  NO_SPOILER_REVEALS,
  SPOILER_FREE_COOKIE,
  isSpoilerConcealed,
  revealSpoilers,
  type SpoilerReveals,
  type SpoilerRevealTarget,
  type SpoilerScope,
} from "./spoiler";

export { gameWinner, parseStreamScoreProposal, winsNeeded } from "./stream-score";

export {
  isForbiddenStreamScoreSource,
  streamScoreBestOfMismatch,
  streamScoreConfirmBlockers,
  streamScoreGameNeedsCheck,
  streamScoreSeriesResults,
} from "./stream-score-review";

export { countryCode } from "./country-code";

export {
  ON_THIS_DAY_MIN_YEAR,
  ON_THIS_DAY_SOURCE_URL_MAX_LENGTH,
  ON_THIS_DAY_TEXT_MAX_LENGTH,
  SITE_TIME_ZONE,
  calendarDayIn,
  formatIsoDay,
  isMonthDay,
  parseIsoDay,
  type CalendarDay,
} from "./on-this-day";

export { DATA_SOURCE_URL_MAX_LENGTH, isAcceptedDataSourceUrl } from "./data-source-url";

export { isForbiddenSourceHost, isLiquipediaSourceHost } from "./source-host";

export { internalSitePath } from "./site-link";

export {
  NEWS_MENTION_KINDS,
  extractNewsMentionRefs,
  type NewsMention,
  type NewsMentionKind,
  type NewsMentionRefs,
} from "./news-mention";

export { isNonEmptyDateInput, isNonEmptyString } from "./text";

export { NEWS_NOTE_BODY_MAX_LENGTH, NEWS_NOTE_QUOTE_MAX_LENGTH } from "./news-note";
