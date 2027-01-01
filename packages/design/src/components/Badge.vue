<script setup lang="ts">
import type { BadgeColor } from "../types.ts";

const { color = "neutral", label = null } = defineProps<{
  color?: BadgeColor;
  label?: string | number | null;
}>();
</script>

<template>
  <span class="sb-badge" :data-color="color">
    <slot>
      <span class="sb-badge__label">{{ label }}</span>
    </slot>
  </span>
</template>

<style scoped>
@layer components {
  .sb-badge {
    border-radius: var(--sb-radius-pill);
    --tone: var(--sb-text);

    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
    padding: 0.25rem 0.375rem;
    background: color-mix(in oklab, var(--tone) 10%, transparent);
    box-shadow: inset 0 0 0 var(--sb-outline-width)
      color-mix(in oklab, var(--tone) 25%, transparent);
    color: var(--tone);
    font-size: 10px;
    font-weight: 500;
    line-height: 0.75rem;
  }

  .sb-badge[data-color="neutral"] {
    background: var(--sb-bg-elevated);
    box-shadow: inset 0 0 0 var(--sb-outline-width) var(--sb-border);
  }

  .sb-badge[data-color="info"] {
    --tone: var(--sb-info);
  }

  .sb-badge[data-color="success"] {
    --tone: var(--sb-success);
  }

  .sb-badge[data-color="warning"] {
    --tone: var(--sb-warning);
  }

  .sb-badge[data-color="danger"] {
    --tone: var(--sb-error);
  }

  .sb-badge__label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
