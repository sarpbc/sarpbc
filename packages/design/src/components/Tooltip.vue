<script setup lang="ts">
import {
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from "reka-ui";

import type { OverlaySide } from "../types.ts";

const { side = "top", text } = defineProps<{
  side?: OverlaySide;
  text: string;
}>();
</script>

<template>
  <TooltipProvider :delay-duration="300">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent class="sb-tooltip" :side="side" :side-offset="6" :collision-padding="8">
          {{ text }}
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>

<style>
/* Not scoped: Reka renders the content through a portal, which drops the scope attribute. */
@layer components {
  .sb-tooltip {
    z-index: 50;
    max-width: 20rem;
    padding: 0.375rem 0.625rem;
    border-radius: var(--sb-radius-control);
    background: var(--sb-bg);
    box-shadow:
      inset 0 0 0 1px var(--sb-border),
      0 4px 12px rgb(0 0 0 / 0.12);
    color: var(--sb-text-highlighted);
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1rem;
    overflow-wrap: anywhere;
    transform-origin: var(--reka-tooltip-content-transform-origin);
  }

  .sb-tooltip[data-state="delayed-open"] {
    animation: sb-tooltip-in var(--sb-duration-fast) var(--sb-ease-out);
  }

  @media (prefers-reduced-motion: reduce) {
    .sb-tooltip {
      animation: none !important;
    }
  }
}

@keyframes sb-tooltip-in {
  from {
    opacity: 0;
    scale: 0.96;
  }
}
</style>
