import type { TabLink } from "@sarpbc/design";
import type { MaybeRefOrGetter } from "vue";
import type { LocationQuery } from "vue-router";
import type { EntityKind } from "~/types/entity";

const PROFILE_TABS = {
  player: ["info", "matches", "stats", "events", "trophies", "earnings"],
  team: ["info", "matches", "events", "trophies", "earnings"],
} as const satisfies Record<EntityKind, readonly string[]>;

export type EntityProfileTab = (typeof PROFILE_TABS)[EntityKind][number];

const parseProfileTab = (kind: EntityKind, value: LocationQuery[string] | number | undefined) =>
  PROFILE_TABS[kind].find((tab) => tab === value) ?? "info";

/** Links to the profile tabs of `profilePath`; none is current when `onProfile` is false. */
export const useEntityTabs = (
  kind: EntityKind,
  profilePath: MaybeRefOrGetter<string>,
  onProfile = true,
) => {
  const route = useRoute();
  const { t } = useI18n();

  const tab = computed(() => parseProfileTab(kind, route.query.tab));

  const tabItems = computed(() =>
    PROFILE_TABS[kind].map(
      (value) =>
        ({
          active: onProfile && tab.value === value,
          label: t(`page.${kind}.slug.tabs.${value}`),
          to: { path: toValue(profilePath), query: value === "info" ? {} : { tab: value } },
        }) satisfies TabLink,
    ),
  );

  return { tab, tabItems };
};
