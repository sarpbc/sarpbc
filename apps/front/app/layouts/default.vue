<template>
  <main class="w-full min-h-svh flex flex-col items-center">
    <NavHeader />
    <div class="hub-soft w-full flex flex-1 flex-col items-center pt-header pb-6 md:pb-24">
      <div class="w-full max-w-7xl flex flex-1 flex-col py-4 px-2 md:pt-8 xl:px-0">
        <div
          class="flex flex-1 flex-col gap-2 md:grid md:grid-cols-12 md:gap-8 lg:gap-12 xl:gap-16"
        >
          <div class="hidden min-w-0 md:flex md:col-span-3">
            <HubColumn variant="main">
              <ClientOnly>
                <LazyMatchLateralBar />
              </ClientOnly>
            </HubColumn>
          </div>

          <HubColumn variant="main" class="md:col-span-6">
            <slot />
          </HubColumn>

          <HubColumn variant="rail" class="hidden gap-12 md:col-span-3 md:flex">
            <ClientOnly>
              <LazyForumPreview hydrate-on-idle />
              <LazyGameSidebarPromo hydrate-on-idle />
              <LazyTransferLatest stacked hydrate-on-idle />
              <LazyStreamerRail hydrate-on-idle />
            </ClientOnly>
          </HubColumn>
        </div>
      </div>
    </div>
    <LazyNavFooter hydrate-on-visible class="mt-auto" />
    <LazyLandingCookiePopup hydrate-on-idle />
  </main>
</template>
