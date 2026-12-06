import type { PlayerAwardType } from "@sarpbc/types";

export const usePlayerAwardLabels = () => {
  const { t } = useI18n();

  return {
    awardTypeLabel: (awardType: PlayerAwardType) => t(`page.player.slug.awards.types.${awardType}`),
  };
};
