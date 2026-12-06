import type { TabLink } from "@sarpbc/design";
import type { MaybeRefOrGetter } from "vue";
import type { LocationQuery } from "vue-router";
import type { EntityKind } from "~/types/entity";

const PROFILE_TABS = ["info", "matches", "events", "trophies", "earnings"] as const;

export type EntityProfileTab = (typeof PROFILE_TABS)[number];

export type EntityListTab = "upcoming" | "past";

type EntityListTabKey = "matches" | "events";

interface ProfileTabQuery {
  tab: EntityProfileTab;
  matches?: string;
  events?: string;
  [key: string]: string | undefined;
}

const parseProfileTab = (value: LocationQuery[string] | number | undefined) =>
  PROFILE_TABS.find((tab) => tab === value) ?? "info";

/** Links to the profile tabs of `profilePath`; none is current when `onProfile` is false. */
export const useEntityTabs = (
  kind: EntityKind,
  profilePath: MaybeRefOrGetter<string>,
  onProfile = true,
) => {
  const route = useRoute();
  const { t } = useI18n();

  const tab = computed(() => parseProfileTab(route.query.tab));

  const tabQuery = (value: EntityProfileTab) => {
    if (value === "info") {
      return {};
    }

    const query: ProfileTabQuery = { tab: value };

    if (value === "matches" || value === "events") {
      const current = route.query[value];

      if (current !== undefined && current !== null && current !== "") {
        query[value] = String(current);
      }
    }

    return query;
  };

  const tabItems = computed(() =>
    PROFILE_TABS.map(
      (value) =>
        ({
          active: onProfile && tab.value === value,
          label: t(`page.${kind}.slug.tabs.${value}`),
          to: { path: toValue(profilePath), query: tabQuery(value) },
        }) satisfies TabLink,
    ),
  );

  return { tab, tabItems };
};

export const useEntityListTab = (key: EntityListTabKey) => {
  const route = useRoute();
  const router = useRouter();

  const tab = computed<EntityListTab>(() => (route.query[key] === "past" ? "past" : "upcoming"));

  const emptyIcon = computed(() =>
    tab.value === "past"
      ? "i-fluent-checkmark-circle-24-regular"
      : "i-fluent-calendar-clock-24-regular",
  );

  const setTab = (value: string | number) => {
    if (value === "past") {
      void router.replace({ query: { ...route.query, [key]: "past" } });

      return;
    }

    const { [key]: _removed, ...query } = route.query;
    void router.replace({ query });
  };

  return { emptyIcon, setTab, tab };
};
