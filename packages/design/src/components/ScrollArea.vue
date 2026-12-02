<script setup lang="ts">
import {
  ScrollAreaCorner,
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "reka-ui";

import type { ScrollOrientation } from "../types.ts";

const { orientation = "vertical" } = defineProps<{ orientation?: ScrollOrientation }>();
</script>

<template>
  <ScrollAreaRoot class="sb-scroll-area" type="hover" :data-orientation="orientation">
    <ScrollAreaViewport class="sb-scroll-area__viewport">
      <slot />
    </ScrollAreaViewport>
    <ScrollAreaScrollbar
      v-if="orientation !== 'horizontal'"
      class="sb-scroll-area__scrollbar"
      orientation="vertical"
    >
      <ScrollAreaThumb class="sb-scroll-area__thumb" />
    </ScrollAreaScrollbar>
    <ScrollAreaScrollbar
      v-if="orientation !== 'vertical'"
      class="sb-scroll-area__scrollbar"
      orientation="horizontal"
    >
      <ScrollAreaThumb class="sb-scroll-area__thumb" />
    </ScrollAreaScrollbar>
    <ScrollAreaCorner v-if="orientation === 'both'" />
  </ScrollAreaRoot>
</template>

<style>
/* Not scoped: Reka renders the viewport as a fragment, which drops the scope attribute. */
@layer components {
  .sb-scroll-area {
    position: relative;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sb-scroll-area__viewport {
    flex: 1 1 0%;
    width: 100%;
    min-height: 0;
    overscroll-behavior: contain;
    outline: none;
  }

  .sb-scroll-area__viewport:focus-visible {
    box-shadow: inset 0 0 0 1px var(--sb-primary);
  }

  .sb-scroll-area__scrollbar {
    display: flex;
    padding: 0.125rem;
    touch-action: none;
    user-select: none;
    animation: sb-fade-in var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-scroll-area__scrollbar[data-orientation="vertical"] {
    width: 0.5rem;
  }

  .sb-scroll-area__scrollbar[data-orientation="horizontal"] {
    flex-direction: column;
    height: 0.5rem;
  }

  .sb-scroll-area__thumb {
    position: relative;
    flex: 1;
    border-radius: 9999px;
    background: var(--sb-text-dimmed);
  }

  .sb-scroll-area__thumb:hover {
    background: var(--sb-text-muted);
  }
}

/* WARNING: unlayered and important to beat Reka's inline `min-width: fit-content`, which would shrink narrow content below the viewport. */
.sb-scroll-area:not([data-orientation="vertical"]) > .sb-scroll-area__viewport > * {
  width: max-content;
  min-width: 100% !important;
}
</style>
