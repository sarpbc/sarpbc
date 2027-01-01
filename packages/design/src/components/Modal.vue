<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  VisuallyHidden,
} from "reka-ui";

import { useDesignAdapters } from "../adapters.ts";

import type { ModalSize } from "../types.ts";

import Button from "./Button.vue";
import ScrollArea from "./ScrollArea.vue";

const open = defineModel<boolean>("open", { default: false });

const {
  description = null,
  dismissible = true,
  size = "md",
  title,
} = defineProps<{
  description?: string | null;
  dismissible?: boolean;
  size?: ModalSize;
  title: string;
}>();

const adapters = useDesignAdapters();

const keepOpen = (event: Event) => {
  if (!dismissible) {
    event.preventDefault();
  }
};
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger v-if="$slots.default" as-child>
      <slot />
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="sb-modal__overlay" />
      <DialogContent
        class="sb-modal"
        :data-size="size"
        @interact-outside="keepOpen"
        @escape-key-down="keepOpen"
      >
        <template v-if="$slots.content">
          <VisuallyHidden>
            <DialogTitle>{{ title }}</DialogTitle>
            <DialogDescription v-if="description !== null">{{ description }}</DialogDescription>
          </VisuallyHidden>
          <slot name="content" />
        </template>
        <template v-else>
          <header class="sb-modal__header">
            <div class="sb-modal__heading">
              <DialogTitle class="sb-modal__title">{{ title }}</DialogTitle>
              <DialogDescription v-if="description !== null" class="sb-modal__description">
                {{ description }}
              </DialogDescription>
            </div>
            <DialogClose v-if="dismissible" as-child>
              <Button
                variant="tertiary"
                icon="i-lucide-x"
                :aria-label="adapters.translate('close')"
              />
            </DialogClose>
          </header>
          <ScrollArea v-if="$slots.body" class="sb-modal__body">
            <div class="sb-modal__body-content">
              <slot name="body" />
            </div>
          </ScrollArea>
          <footer v-if="$slots.footer" class="sb-modal__footer">
            <slot name="footer" />
          </footer>
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
/* Not scoped: Reka renders the content through a portal, which drops the scope attribute. */
@layer components {
  .sb-modal__overlay {
    position: fixed;
    z-index: 50;
    inset: 0;
    background: var(--sb-scrim);
    animation: sb-fade-in var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-modal__overlay[data-state="closed"] {
    animation: sb-fade-out var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-modal {
    position: fixed;
    z-index: 50;
    border-radius: var(--sb-radius-dialog);
    inset: 1rem 1rem auto;
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 2rem);
    margin-inline: auto;
    background: var(--sb-bg);
    box-shadow:
      inset 0 0 0 var(--sb-outline-width) var(--sb-border),
      0 10px 30px rgb(0 0 0 / 0.2);
    animation: sb-modal-in var(--sb-duration-base) var(--sb-ease-out);
  }

  .sb-modal[data-state="closed"] {
    animation: sb-fade-out var(--sb-duration-fast) var(--sb-ease-out);
  }

  .sb-modal:has(> .sb-modal__header) {
    gap: 1.25rem;
    padding-block: 1.25rem;
  }

  .sb-modal__header > .sb-button {
    margin-inline-end: -0.375rem;
  }

  @media (width >= 40rem) {
    .sb-modal {
      top: 50%;
      max-width: 32rem;
      translate: 0 -50%;
    }

    .sb-modal[data-size="lg"] {
      max-width: 42rem;
    }

    .sb-modal[data-size="xl"] {
      max-width: 48rem;
    }

    .sb-modal[data-size="2xl"] {
      max-width: 56rem;
    }

    .sb-modal[data-size="full"] {
      inset: 1rem;
      max-width: none;
      translate: none;
    }
  }

  .sb-modal:focus-visible {
    outline: none;
  }

  .sb-modal__header {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    justify-content: space-between;
    padding-inline: 1.25rem;
  }

  .sb-modal__heading {
    display: flex;
    min-width: 0;
    min-height: 1.75rem;
    flex-direction: column;
    justify-content: center;
  }

  .sb-modal__title {
    margin: 0;
    color: var(--sb-text-highlighted);
    font-size: 1.25rem;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.75rem;
    text-box: trim-both cap alphabetic;
  }

  .sb-modal__description {
    margin: 0.5rem 0 0;
    color: var(--sb-text-muted);
    font-size: 0.875rem;
    line-height: 1.25rem;
  }

  .sb-modal__body {
    flex: 1;
    min-height: 0;
  }

  .sb-modal__body-content {
    padding-inline: 1.25rem;
  }

  .sb-modal__footer {
    display: flex;
    gap: 0.375rem;
    align-items: center;
    justify-content: flex-end;
    padding-inline: 1.25rem;
  }

  @media (width >= 40rem) {
    .sb-modal:has(> .sb-modal__header) {
      padding-block: 1.5rem;
    }

    .sb-modal__header,
    .sb-modal__body-content,
    .sb-modal__footer {
      padding-inline: 1.5rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sb-modal,
    .sb-modal__overlay {
      animation: none;
    }
  }
}

@keyframes sb-modal-in {
  from {
    opacity: 0;
    scale: 0.97;
  }
}
</style>
