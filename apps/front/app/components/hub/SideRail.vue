<template>
  <HubColumn variant="rail" class="hidden gap-12 md:col-span-3 md:flex">
    <LazyForumPreview hydrate-on-visible />
    <ClientOnly>
      <LazyGameSidebarPromo hydrate-on-idle />
      <LazyTransferLatest stacked hydrate-on-idle />
      <LazyStreamerRail hydrate-on-idle />
    </ClientOnly>
  </HubColumn>
</template>
