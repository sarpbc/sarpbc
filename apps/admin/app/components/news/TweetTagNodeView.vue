<script setup lang="ts">
import { NodeViewWrapper } from "@tiptap/vue-3";
import type { NodeViewProps } from "@tiptap/vue-3";

const { node, selected } = defineProps<NodeViewProps>();
</script>

<template>
  <NodeViewWrapper
    as="div"
    class="my-3 rounded-surface"
    :class="{ 'ring-2 ring-primary ring-offset-2 ring-offset-default': selected }"
    contenteditable="false"
    data-drag-handle
  >
    <SarpTweetTag :url="String(node.attrs.url ?? '')" />
  </NodeViewWrapper>
</template>
