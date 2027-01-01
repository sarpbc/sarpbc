<script setup lang="ts">
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionRoot,
  AccordionTrigger,
} from "reka-ui";

import { useDesignAdapters } from "../adapters.ts";

const { items } = defineProps<{
  items: readonly { label: string; content: string }[];
}>();

const adapters = useDesignAdapters();
</script>

<template>
  <AccordionRoot type="single" collapsible class="sb-accordion" :unmount-on-hide="false">
    <AccordionItem
      v-for="(item, index) in items"
      :key="index"
      :value="String(index)"
      class="sb-accordion__item"
    >
      <AccordionHeader as="h3" class="sb-accordion__header">
        <AccordionTrigger class="sb-accordion__trigger">
          <span class="sb-accordion__label">{{ item.label }}</span>
          <component
            :is="adapters.icon"
            name="i-lucide-chevron-down"
            class="sb-accordion__icon"
            aria-hidden="true"
          />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionContent class="sb-accordion__content">
        <p class="sb-accordion__text">{{ item.content }}</p>
      </AccordionContent>
    </AccordionItem>
  </AccordionRoot>
</template>

<style scoped>
@layer components {
  .sb-accordion {
    border-radius: var(--sb-radius-surface);
    box-shadow: inset 0 0 0 var(--sb-outline-width) var(--sb-border);
  }

  .sb-accordion__item + .sb-accordion__item {
    border-top: var(--sb-outline-width) solid var(--sb-border);
  }

  .sb-accordion__header {
    margin: 0;
  }

  .sb-accordion__trigger {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 0.5rem;
    border-radius: var(--sb-radius-surface);
    color: var(--sb-text-highlighted);
    font-size: 0.875rem;
    line-height: 1.25rem;
    text-align: start;
    cursor: pointer;
  }

  .sb-accordion__trigger:focus-visible {
    outline: 2px solid var(--sb-primary);
    outline-offset: -2px;
  }

  .sb-accordion__label {
    flex: 1;
    min-width: 0;
  }

  .sb-accordion__icon {
    width: 1rem;
    height: 1rem;
    flex-shrink: 0;
    color: var(--sb-text-muted);
    transition: transform var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-accordion__trigger[data-state="open"] .sb-accordion__icon {
    transform: rotate(180deg);
  }

  .sb-accordion__content {
    overflow: hidden;
  }

  .sb-accordion__content[data-state="open"] {
    animation: sb-accordion-down var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-accordion__content[data-state="closed"] {
    animation: sb-accordion-up var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-accordion__text {
    margin: 0;
    padding: 0 0.5rem 0.75rem;
    color: var(--sb-text-muted);
    font-size: 0.875rem;
    line-height: 1.375rem;
    text-wrap: pretty;
  }
}

@keyframes sb-accordion-down {
  from {
    height: 0;
  }

  to {
    height: var(--reka-accordion-content-height);
  }
}

@keyframes sb-accordion-up {
  from {
    height: var(--reka-accordion-content-height);
  }

  to {
    height: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sb-accordion__content,
  .sb-accordion__icon {
    animation: none;
    transition: none;
  }
}
</style>
