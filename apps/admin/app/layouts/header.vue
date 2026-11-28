<template>
  <div class="flex h-dvh w-full flex-col overflow-hidden">
    <div
      class="grid h-header w-full shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)] items-center gap-2 px-2 py-2 shadow-[inset_0_-1px_0_var(--sb-border)] sm:gap-4 sm:px-4 lg:px-8"
    >
      <div class="flex min-w-0 items-center gap-2">
        <NavDrawer />
        <div class="min-w-0 [&_ol]:flex-nowrap">
          <slot name="breadcrumb" />
        </div>
      </div>
      <div class="flex min-w-0 justify-center">
        <NavCommandPalette />
      </div>
      <div class="flex min-w-0 justify-end gap-2">
        <slot name="action" />
      </div>
    </div>
    <div class="flex-1 overflow-y-auto">
      <slot />
    </div>
  </div>
</template>
