import type { PlayerAwardType, SeasonAwardType } from "@sarpbc/types";

export const usePlayerAwardLabels = () => {
  const { t } = useI18n();

  return {
    awardTypeLabel: (awardType: PlayerAwardType) => t(`page.player.slug.awards.types.${awardType}`),
    seasonAwardTypeLabel: (awardType: SeasonAwardType) =>
      t(`page.player.slug.awards.seasonTypes.${awardType}`),
  };
};
