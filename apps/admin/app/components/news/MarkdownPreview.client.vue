<script setup lang="ts">
import type { MDCParserResult } from "@nuxtjs/mdc";
import { parseMarkdown } from "@nuxtjs/mdc/runtime";
import { newsMdcComponents } from "~/utils/news-mdc-components";

const { value } = defineProps<{
  value: string;
}>();

const parsed = ref<MDCParserResult | null>(null);

const proseClass =
  "sb-prose news-prose text-default [&>:first-child]:mt-0 [&_h2]:in-prose:text-lg [&_h2]:in-prose:font-medium [&_h2]:in-prose:text-highlighted [&_h2]:in-prose:mt-6 [&_h2]:in-prose:mb-3 [&_h2]:in-prose:first:mt-0 [&_h3]:in-prose:font-medium [&_h3]:in-prose:text-highlighted [&_h3]:in-prose:mb-2 [&_h3]:in-prose:mt-4 [&_p]:in-prose:mt-0 [&_p]:in-prose:mb-3 [&_ul]:in-prose:list-disc [&_ul]:in-prose:list-inside [&_ul]:in-prose:space-y-1 [&_ul]:in-prose:mb-3 [&_ol]:in-prose:list-decimal [&_ol]:in-prose:list-inside [&_ol]:in-prose:space-y-1 [&_ol]:in-prose:mb-3 [&_a]:in-prose:text-highlighted [&_a]:in-prose:hover:text-primary [&_a]:in-prose:font-medium [&_strong]:in-prose:text-highlighted";

watch(
  () => value.trim(),
  async (markdown) => {
    parsed.value = markdown ? await parseMarkdown(markdown) : null;
  },
  { immediate: true },
);
</script>

<template>
  <MDCRenderer
    v-if="parsed?.body"
    :body="parsed.body"
    :data="parsed.data"
    :components="newsMdcComponents"
    :class="proseClass"
  />
</template>
