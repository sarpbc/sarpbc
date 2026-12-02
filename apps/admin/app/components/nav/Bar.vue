<script setup lang="ts">
import { onKeyStroke, useTimeoutFn } from "@vueuse/core";

const NAV_CLOSE_DELAY_MS = 120;

const localePath = useLocalePath();
const user = useUser();

const navOpen = ref(false);
const userMenuOpen = ref(false);
const settingsOpen = ref(false);
const pointerInNav = ref(false);
const { loggingOut, logout } = useLogout();

const links = useAdminNavLinks();

const { start: scheduleCloseNav, stop: cancelCloseNav } = useTimeoutFn(
  () => {
    if (!pointerInNav.value && !userMenuOpen.value) {
      navOpen.value = false;
    }
  },
  NAV_CLOSE_DELAY_MS,
  { immediate: false },
);

const openNav = () => {
  cancelCloseNav();
  navOpen.value = true;
};

const onNavEnter = () => {
  pointerInNav.value = true;
  openNav();
};

const onNavLeave = () => {
  pointerInNav.value = false;
  scheduleCloseNav();
};

const openSettings = () => {
  userMenuOpen.value = false;
  settingsOpen.value = true;
};

watch(userMenuOpen, (open) => {
  if (open) {
    openNav();

    return;
  }

  scheduleCloseNav();
});

onKeyStroke("Escape", () => {
  if (userMenuOpen.value) {
    userMenuOpen.value = false;

    return;
  }

  if (navOpen.value) {
    navOpen.value = false;
  }
});
</script>

<template>
  <!-- native-control: invisible edge zone that reveals the navigation -->
  <button
    type="button"
    class="fixed inset-y-0 left-0 z-40 hidden w-3 lg:pointer-fine:block"
    :aria-label="$t('page.nav.openMenu')"
    :aria-expanded="navOpen"
    aria-controls="admin-nav"
    @mouseenter="onNavEnter"
    @focus="onNavEnter"
    @mouseleave="onNavLeave"
    @blur="onNavLeave"
  />

  <aside
    id="admin-nav"
    class="fixed inset-y-0 left-0 z-50 hidden h-svh w-52 flex-col border-r border-default bg-default p-2 transition-transform duration-normal ease-emphasized motion-reduce:transition-none lg:pointer-fine:flex"
    :class="navOpen ? 'translate-x-0' : 'pointer-events-none -translate-x-full'"
    :aria-hidden="!navOpen"
    @mouseenter="onNavEnter"
    @mouseleave="onNavLeave"
  >
    <SLink
      :to="localePath('/')"
      class="mb-2 flex flex-row items-center gap-2 px-2 py-1"
      :aria-label="$t('page.nav.home')"
    >
      <img
        src="/sarpbc.svg"
        :alt="$t('page.home.logoAlt')"
        width="32"
        height="32"
        decoding="async"
        class="size-8 bg-transparent"
      />
      <span class="text-sm font-semibold tracking-tight">{{ $t("page.nav.admin") }}</span>
    </SLink>

    <SScrollArea class="min-h-0 flex-1">
      <SNavigationMenu
        orientation="vertical"
        :items="links"
        class="data-[orientation=vertical]:w-full"
      />
    </SScrollArea>

    <SPopover v-if="user" v-model:open="userMenuOpen" align="start" side="top">
      <SButton
        variant="tertiary"
        class="mt-2 w-full justify-start gap-2"
        :aria-label="$t('page.home.signedInAs')"
        aria-haspopup="menu"
        :aria-expanded="userMenuOpen"
      >
        <template #leading>
          <SAvatar :src="user.avatarUrl ?? undefined" :alt="user.userName" size="xs" />
        </template>
        <span class="block min-w-0 truncate" translate="no">{{ user.userName }}</span>
      </SButton>
      <template #content>
        <div class="flex w-(--reka-popover-trigger-width) flex-col p-1" role="menu">
          <p class="truncate px-2 py-1.5 text-xs text-muted" translate="no">
            {{ user.email }}
          </p>
          <SButton
            variant="tertiary"
            icon="i-fluent-settings-24-regular"
            class="justify-start"
            role="menuitem"
            :label="$t('settings.open')"
            @click="openSettings"
          />
          <SButton
            variant="tertiary"
            danger
            icon="i-fluent-sign-out-24-regular"
            class="justify-start"
            role="menuitem"
            :label="loggingOut ? $t('page.home.loggingOut') : $t('page.home.logout')"
            :loading="loggingOut"
            :disabled="loggingOut"
            @click="logout"
          />
        </div>
      </template>
    </SPopover>
  </aside>

  <SettingsModal v-model:open="settingsOpen" />
</template>
