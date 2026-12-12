<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "reka-ui";

import { useDesignAdapters } from "../adapters.ts";

import type { MenuItem, OverlayAlign } from "../types.ts";

const { align = "start", items } = defineProps<{
  align?: OverlayAlign;
  items: readonly (readonly MenuItem[])[];
}>();

const adapters = useDesignAdapters();
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger as-child>
      <slot />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="sb-menu" :align="align" :side-offset="4" :collision-padding="8">
        <template v-for="(group, index) in items" :key="index">
          <DropdownMenuSeparator v-if="index > 0" class="sb-menu__separator" />
          <DropdownMenuGroup>
            <DropdownMenuItem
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
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style src="../styles/menu.css"></style>
