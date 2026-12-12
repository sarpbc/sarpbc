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

import MenuGroups from "./MenuGroups.vue";

import type { MenuItem } from "../types.ts";

const { items } = defineProps<{
  items: readonly (readonly MenuItem[])[];
}>();
</script>

<template>
  <ContextMenuRoot :modal="false">
    <ContextMenuTrigger as-child>
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent class="sb-menu" :collision-padding="8">
        <MenuGroups
          :items="items"
          :group="ContextMenuGroup"
          :item="ContextMenuItem"
          :separator="ContextMenuSeparator"
        />
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<style src="../styles/menu.css"></style>
