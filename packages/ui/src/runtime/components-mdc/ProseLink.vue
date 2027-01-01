<script setup lang="ts">
import { internalSitePath } from "@sarpbc/utils";
import { SITE_ORIGIN } from "../../config";

const {
  href = "",
  rel = null,
  target = null,
} = defineProps<{
  href?: string;
  rel?: string | string[] | null;
  target?: string | null;
}>();

const { publicSiteUrl } = useRuntimeConfig().public;

const link = computed(() => {
  const path = internalSitePath(href, SITE_ORIGIN);

  if (path === null) {
    return { href, rel: rel === null ? null : [rel].flat().join(" "), target };
  }

  if (publicSiteUrl === "" || !path.startsWith("/")) {
    return { noPrefetch: true, to: path };
  }

  return { href: `${publicSiteUrl}${path}`, rel: "noopener noreferrer", target: "_blank" };
});
</script>

<template>
  <NuxtLink v-bind="link">
    <slot />
  </NuxtLink>
</template>
