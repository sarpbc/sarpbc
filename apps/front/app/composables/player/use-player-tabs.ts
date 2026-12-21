import type { TabLink } from "@sarpbc/design";
import type { MaybeRefOrGetter } from "vue";
import { playerPath, playerStatsPath } from "@sarpbc/utils";

const STATS_TAB_INDEX = 2;

/** The profile tabs of a player, with the link to their stats page among them. */
export const usePlayerTabs = (slug: MaybeRefOrGetter<string>, onStats = false) => {
  const { t } = useI18n();
  const localePath = useLocalePath();

  const { tab, tabItems: profileTabs } = useEntityTabs(
    "player",
    () => localePath(playerPath(toValue(slug))),
    !onStats,
  );

  const tabItems = computed(() => {
    const items: TabLink[] = [...profileTabs.value];

    return items.toSpliced(STATS_TAB_INDEX, 0, {
      active: onStats,
      label: t("page.player.slug.tabs.stats"),
      to: localePath(playerStatsPath(toValue(slug))),
    });
  });

  return { tab, tabItems };
};
