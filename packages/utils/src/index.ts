export {
  getApiErrorStatus,
  getApiErrorBody,
  getApiErrorMessage,
  getApiErrorCode,
  type ApiErrorBody,
} from "./api-error";

export {
  NEWS_SEO_DESCRIPTION_MAX_LENGTH,
  excerptFromNewsContent,
  newsContentToPlainText,
} from "./news-content";

export { readingTimeMinutes } from "./news-reading-time";

export { INDEXNOW_KEY_PATTERN } from "./indexnow";

export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination";

export { TOKEN_NAME_MAX_LENGTH } from "./token";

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
  isTweetImageUrl,
  newsTweetTagStart,
  parseNewsTweetTag,
  parseTweetUrl,
  serializeNewsTweetTag,
  tweetImageProxyPath,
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
  type ParsedStreamUrl,
  type StreamUrlError,
} from "./stream";

export {
  MAX_VIEWERS,
  VIEWERSHIP_SOURCE_NAME_MAX_LENGTH,
  VIEWERSHIP_SOURCE_URL_MAX_LENGTH,
  isForbiddenViewershipSource,
  parseViewership,
  type ParsedViewership,
  type ViewershipError,
} from "./viewership";

export {
  TEAM_ALIAS_NAME_MAX_LENGTH,
  TEAM_ALIAS_URL_MAX_LENGTH,
  parseTeamAlias,
  teamAliasInForce,
  teamAliasesOverlap,
  type DatedTeamName,
  type ParsedTeamAlias,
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
  matchSlug,
  stageSlug,
  toSlug,
} from "./entity-slug";

export {
  circuitPath,
  countryPath,
  seasonArchivePath,
  forumPostPath,
  localizedPath,
  matchPath,
  newsPath,
  newsWeekPath,
  playerPath,
  stageMatchesPath,
  stageStatsPath,
  staffPath,
  teamPath,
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

export { hasFrenchTranslation, localizedNewsFields, type LocalizedNewsFields } from "./news-locale";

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
  winnerFromResults,
  type MatchLifecycle,
  type MatchResultScore,
} from "./match-lifecycle";

export { distinctStageName, tournamentStageLabel } from "./tournament-label";

export { INTERNAL_API_HEADER, INTERNAL_CLIENT_HEADER, resolveApiBase } from "./internal-api";

export {
  TEAM_SIZE_BY_FORMAT,
  participantLogo,
  participantName,
  type NamedParticipant,
  type PicturedParticipant,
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

export {
  CIRCUIT_DESCRIPTION_MAX_LENGTH,
  CIRCUIT_NAME_MAX_LENGTH,
  CIRCUIT_REGION_MAX_LENGTH,
  MAX_CIRCUIT_PLACEMENT,
  MAX_CIRCUIT_POINTS,
  MAX_CIRCUIT_QUALIFICATION_SPOTS,
  MAX_CIRCUIT_SCALE_TIERS,
  MAX_CIRCUIT_SEASON,
  MAX_CIRCUIT_STAGE_TEAMS,
  MIN_CIRCUIT_SEASON,
  WORLDWIDE_CIRCUIT_REGION,
  isWorldwideCircuitRegion,
} from "./circuit";

export {
  MAX_SEASON_FORMAT_PHASES,
  SEASON_AWARD_PRESENTER_MAX_LENGTH,
  SEASON_AWARD_REGION_MAX_LENGTH,
  SEASON_AWARD_SOURCE_URL_MAX_LENGTH,
  SEASON_FORMAT_PHASE_DESCRIPTION_MAX_LENGTH,
  SEASON_FORMAT_PHASE_NAME_MAX_LENGTH,
  SEASON_FORMAT_SUMMARY_MAX_LENGTH,
  SEASON_NAME_MAX_LENGTH,
  SEASON_PATH_LABEL_MAX_LENGTH,
  SEASON_PATH_NOTE_MAX_LENGTH,
  SEASON_PATH_RESULT_MAX_LENGTH,
} from "./season";

export {
  gameWinner,
  parseStreamScoreProposal,
  winsNeeded,
  type ParsedStreamScoreProposal,
  type StreamScoreProposalError,
} from "./stream-score";

export {
  isForbiddenStreamScoreSource,
  streamScoreBestOfMismatch,
  streamScoreConfirmBlockers,
  streamScoreGameNeedsCheck,
  streamScoreSeriesResults,
  type StreamScoreConfirmBlocker,
  type StreamScoreReview,
  type StreamScoreSeriesResult,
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

export { isNonEmptyDateInput, isNonEmptyString } from "./text";

export { TIMELINE_MIN_YEAR, TIMELINE_NAME_MAX_LENGTH, TIMELINE_NOTE_MAX_LENGTH } from "./timeline";

export { NEWS_NOTE_BODY_MAX_LENGTH, NEWS_NOTE_QUOTE_MAX_LENGTH } from "./news-note";
