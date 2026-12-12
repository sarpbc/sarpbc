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

import MenuGroups from "./MenuGroups.vue";

import type { MenuItem, OverlayAlign } from "../types.ts";

const { align = "start", items } = defineProps<{
  align?: OverlayAlign;
  items: readonly (readonly MenuItem[])[];
}>();
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger as-child>
      <slot />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="sb-menu" :align="align" :side-offset="4" :collision-padding="8">
        <MenuGroups
          :items="items"
          :group="DropdownMenuGroup"
          :item="DropdownMenuItem"
          :separator="DropdownMenuSeparator"
        />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style src="../styles/menu.css"></style>
