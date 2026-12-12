<script setup lang="ts">
import {
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "reka-ui";

import { useDesignAdapters } from "../adapters.ts";

import type { MenuItem } from "../types.ts";

const { items } = defineProps<{
  items: readonly (readonly MenuItem[])[];
}>();

const adapters = useDesignAdapters();
</script>

<template>
  <ContextMenuRoot :modal="false">
    <ContextMenuTrigger as-child>
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent class="sb-menu" :collision-padding="8">
        <template v-for="(group, index) in items" :key="index">
          <ContextMenuSeparator v-if="index > 0" class="sb-menu__separator" />
          <ContextMenuGroup>
            <ContextMenuItem
              v-for="item in group"
              :key="item.label"
              class="sb-menu__item"
              :data-danger="item.danger || undefined"
              :disabled="item.disabled"
              @select="item.onSelect"
            >
              <component
                :is="adapters.icon"
                v-if="item.icon !== undefined"
                :name="item.icon"
                class="sb-menu__icon"
              />
              <span class="sb-menu__label">{{ item.label }}</span>
            </ContextMenuItem>
          </ContextMenuGroup>
        </template>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<style src="../styles/menu.css"></style>
