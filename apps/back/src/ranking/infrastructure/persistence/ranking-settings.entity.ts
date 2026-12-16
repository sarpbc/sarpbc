export const RANKING_SETTINGS_ID = 1;

export class RankingSettingsRow {
  id = RANKING_SETTINGS_ID;
  declare firstShare: number;
  declare secondShare: number;
  declare topFourShare: number;
  declare topEightShare: number;
  declare topSixteenShare: number;
  declare partialRosterShare: number;
  declare fullMonths: number;
  declare expiryMonths: number;
}
