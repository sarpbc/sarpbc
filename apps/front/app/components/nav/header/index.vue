<script lang="ts" setup>
import type { NavigationItem } from "@sarpbc/design";

const { t } = useI18n();

const localePath = useLocalePath();
const route = useRoute();

const menuOpen = ref(false);

const homePath = computed(() => localePath("/"));
const matchesPath = computed(() => localePath("/matches"));
const resultsPath = computed(() => localePath("/results"));

const isExactPath = (path: string) => {
  const current = route.path.replace(/\/$/u, "");
  const target = path.replace(/\/$/u, "");

  return current === target;
};

const isSection = (path: string) => isExactPath(path) || route.path.startsWith(`${path}/`);

const isNewsSection = () => {
  if (isExactPath(homePath.value)) {
    return true;
  }

  return /(?:^|\/)news(?:\/|$)/u.test(route.path);
};

const toggleMenu = () => {
  menuOpen.value = !menuOpen.value;
};

const closeMenu = () => {
  menuOpen.value = false;
};

const handleMobileMenuClick = (event: MouseEvent) => {
  if (event.target instanceof Element && event.target.closest("a")) {
    closeMenu();
  }
};

watch(menuOpen, (open) => {
  document.documentElement.classList.toggle("overflow-hidden", open);
});

onBeforeUnmount(() => {
  document.documentElement.classList.remove("overflow-hidden");
});

watch(
  () => route.fullPath,
  () => {
    closeMenu();
  },
);

const items = computed<NavigationItem[]>(() => [
  {
    active: isNewsSection(),
    label: t("general.news"),
    to: homePath.value,
  },
  {
    active: isExactPath(matchesPath.value),
    label: t("general.matches"),
    to: matchesPath.value,
  },
  {
    active: isExactPath(resultsPath.value),
    label: t("general.results"),
    to: resultsPath.value,
  },
  {
    label: t("general.tournaments"),
    to: localePath("/tournaments"),
  },
  {
    label: t("general.ranking"),
    to: localePath("/ranking"),
  },
  {
    label: t("general.stats"),
    to: localePath("/stats/players"),
  },
]);

const mobileItems = computed<NavigationItem[]>(() => [
  ...items.value,
  {
    label: t("general.streamers"),
    to: localePath("/streamers"),
  },
  {
    label: t("general.teams"),
    to: localePath("/team"),
  },
  {
    label: t("general.players"),
    to: localePath("/player"),
  },
  {
    label: t("general.transfers"),
    to: localePath("/transfers"),
  },
  {
    label: t("general.forum"),
    to: localePath("/forum"),
  },
]);

const menuToggleLabel = computed(() =>
  menuOpen.value ? t("components.header.closeMenu") : t("components.header.openMenu"),
);
</script>

<template>
  <header
    class="w-full flex flex-col justify-start fixed top-0 z-50 bg-default overflow-hidden lg:overflow-visible"
  >
    <nav
      class="w-full max-w-7xl px-2 xl:px-0 h-header flex flex-row items-center justify-between mx-auto"
    >
      <div class="h-full flex flex-row items-center">
        <SLink
          :to="$localePath('/')"
          class="flex flex-row flex-1 items-center transition-none"
          :aria-label="$t('components.header.home')"
        >
          <img
            src="/sarpbc.svg"
            alt=""
            width="48"
            height="48"
            fetchpriority="high"
            decoding="async"
            class="size-12 bg-transparent"
          />
        </SLink>
        <SNavigationMenu :items="items" orientation="horizontal" class="hidden md:flex" />
      </div>
      <div class="h-full flex-row flex-1 justify-end items-center gap-4 hidden md:flex">
        <LazyNavHeaderSearch hydrate-on-visible />
        <NavHeaderUser />
      </div>
      <div class="flex items-center md:hidden">
        <SButton
          :icon="
            !menuOpen ? 'i-fluent-text-align-justify-24-regular' : 'i-fluent-dismiss-24-regular'
          "
          variant="tertiary"
          class="flex items-center justify-center size-10 ml-2"
          :aria-label="menuToggleLabel"
          :aria-expanded="menuOpen"
          @click="toggleMenu()"
        />
      </div>
    </nav>
    <Transition name="menu">
      <div
        v-if="menuOpen"
        class="fixed inset-x-0 top-header bottom-0 bg-default md:hidden overflow-y-auto overscroll-contain"
        @click="handleMobileMenuClick"
      >
        <div
          class="w-full max-w-7xl px-9 mx-auto flex flex-col items-center justify-start gap-1.5 pt-6 pb-12 min-h-full"
        >
          <NavHeaderSearch block class="w-full" />
          <SNavigationMenu
            :items="mobileItems"
            orientation="vertical"
            class="w-full [&_a]:text-lg [&_a]:font-medium [&_a]:py-3 [&_button]:text-lg [&_button]:font-medium [&_button]:py-3"
          />
          <div class="w-full flex flex-row flex-wrap items-center justify-start gap-3 pl-2.5 pt-2">
            <NavHeaderUser />
          </div>
        </div>
      </div>
    </Transition>
  </header>
</template>

<style scoped>
.menu-enter-active,
.menu-leave-active {
  transition: opacity var(--duration-normal) ease-out;
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
}
</style>
