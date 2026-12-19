<script lang="ts" setup>
const localePath = useLocalePath();
</script>

<template>
  <main class="w-full min-h-svh flex flex-col bg-default touch-manipulation">
    <header class="w-full shrink-0 border-b border-default">
      <div class="w-full max-w-7xl mx-auto px-2 xl:px-0 h-12 flex flex-row items-center gap-3">
        <SLink
          :to="localePath('/')"
          class="flex items-center"
          :aria-label="$t('components.header.home')"
        >
          <img
            src="/sarpbc.svg"
            alt=""
            width="40"
            height="40"
            decoding="async"
            class="size-10 bg-transparent"
          />
        </SLink>
        <SLink :to="localePath('/game/career')" class="text-sm font-medium text-highlighted">
          {{ $t("page.game.career.title") }}
        </SLink>
        <div class="ml-auto flex items-center gap-2">
          <SettingsLanguageToggle />
          <SettingsThemeSelect />
        </div>
      </div>
    </header>
    <div class="w-full flex-1 flex flex-col items-center px-2 xl:px-0 py-6">
      <div class="w-full max-w-7xl flex flex-1 flex-col">
        <slot />
      </div>
    </div>
    <LazyLandingCookiePopup hydrate-on-idle />
  </main>
</template>
