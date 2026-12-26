<template>
  <div class="w-full min-h-svh flex flex-col items-center">
    <NavHeader />
    <div class="hub-soft w-full flex flex-1 flex-col items-center pt-header pb-6 md:pb-24">
      <div class="w-full max-w-7xl flex flex-1 flex-col py-4 px-2 md:pt-8 xl:px-0">
        <div
          class="flex flex-1 flex-col gap-2 md:grid md:grid-cols-12 md:gap-8 lg:gap-12 xl:gap-16"
        >
          <aside class="hidden min-w-0 md:flex md:col-span-3" :aria-label="$t('general.matches')">
            <HubColumn variant="main">
              <LazyMatchLateralBar hydrate-on-visible />
            </HubColumn>
          </aside>

          <HubColumn as="main" variant="main" class="md:col-span-6">
            <slot />
          </HubColumn>

          <HubSideRail />
        </div>
      </div>
    </div>
    <LazyNavFooter hydrate-on-visible class="mt-auto" />
    <LazyLandingCookiePopup hydrate-on-idle />
  </div>
</template>
