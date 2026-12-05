<script lang="ts" setup>
const { t } = useI18n();

const { search, shortcut = null } = defineProps<{
  search: string;
  shortcut?: string | null;
}>();

const emit = defineEmits<{
  "update:search": [payload: string | null];
  focus: [];
  blur: [];
}>();

const inputRef = useTemplateRef("inputRef");

const updateSearch = (payload: string | null) => {
  emit("update:search", payload);
};

const handleFocus = () => {
  emit("focus");
};

const handleBlur = () => {
  emit("blur");
};

defineExpose({
  blur: () => inputRef.value?.blur(),
  focus: () => inputRef.value?.focus(),
});
</script>

<template>
  <SInput
    ref="inputRef"
    :placeholder="t('components.input.search')"
    :aria-label="t('components.input.search')"
    :model-value="search"
    icon="i-fluent-search-24-regular"
    :aria-keyshortcuts="shortcut ?? undefined"
    @update:model-value="updateSearch"
    @focus="handleFocus"
    @blur="handleBlur"
  >
    <template v-if="shortcut" #trailing>
      <SKbd :value="shortcut" size="sm" />
    </template>
  </SInput>
</template>
