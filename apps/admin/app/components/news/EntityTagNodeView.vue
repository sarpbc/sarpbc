<script setup lang="ts">
import { NodeViewWrapper } from "@tiptap/vue-3";
import type { NodeViewProps } from "@tiptap/vue-3";

const { node, selected } = defineProps<NodeViewProps>();
</script>

<template>
  <NodeViewWrapper as="span" class="inline">
    <span
      class="inline-flex items-center gap-1 rounded-control bg-primary/10 px-1.5 py-0.5 text-sm font-medium text-primary"
      :class="{ 'ring-2 ring-primary': selected }"
      contenteditable="false"
      translate="no"
      data-drag-handle
    >
      <Icon
        :name="
          node.type.name === 'teamTag'
            ? 'i-fluent-people-team-24-regular'
            : 'i-fluent-person-24-regular'
        "
        class="size-3.5 shrink-0"
      />
      @{{ node.attrs.label ?? "" }}
    </span>
  </NodeViewWrapper>
</template>
