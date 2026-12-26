<template>
  <HubColumn
    as="aside"
    variant="rail"
    class="hidden gap-12 md:col-span-3 md:flex"
    :aria-label="$t('components.footer.columns.community')"
  >
    <LazyForumPreview hydrate-on-visible />
    <ClientOnly>
      <LazyGameSidebarPromo hydrate-on-idle />
      <LazyTransferLatest stacked hydrate-on-idle />
      <LazyStreamerRail hydrate-on-idle />
    </ClientOnly>
  </HubColumn>
</template>
