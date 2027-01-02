import { shortTeamName } from "~/utils/short-team-name";

export const useOpenSlotLabel = () => {
  const { t } = useI18n();

  return (candidates: readonly [string, string] | undefined) =>
    candidates
      ? t("components.match.eitherTeam", {
          teamA: shortTeamName(candidates[0]),
          teamB: shortTeamName(candidates[1]),
        })
      : t("components.match.tbd");
};
