<script lang="ts" setup>
import { useMediaQuery } from "@vueuse/core";

const { count } = defineProps<{ count: number }>();

const { t } = useI18n();

const open = ref(false);
const isNarrow = useMediaQuery("(max-width: 639px)", { ssrWidth: 1024 });
const trigger = useTemplateRef<ComponentPublicInstance>("trigger");

defineExpose({
  focus: () => {
    if (trigger.value?.$el instanceof HTMLElement) {
      trigger.value.$el.focus();
    }
  },
});
</script>

<template>
  <SSlideover v-if="isNarrow" v-model:open="open" :title="t('common.statsFilters.label')">
    <SButton
      ref="trigger"
      variant="secondary"
      icon="i-fluent-filter-24-regular"
      :label="t('common.statsFilters.label')"
    >
      <template v-if="count > 0" #trailing><SBadge :label="count" /></template>
    </SButton>
    <template #body><slot /></template>
  </SSlideover>
  <SPopover v-else v-model:open="open" align="start">
    <SButton
      ref="trigger"
      variant="secondary"
      icon="i-fluent-filter-24-regular"
      :label="t('common.statsFilters.label')"
    >
      <template v-if="count > 0" #trailing><SBadge :label="count" /></template>
    </SButton>
    <template #content>
      <div class="w-88 p-4"><slot /></div>
    </template>
  </SPopover>
</template>
