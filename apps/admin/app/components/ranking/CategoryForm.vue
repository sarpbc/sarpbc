<script lang="ts" setup>
import type { RankingCategory, RankingCategoryInput } from "@sarpbc/types";

const { category = null, saving } = defineProps<{
  category?: RankingCategory | null;
  saving: boolean;
}>();

const emit = defineEmits<{ remove: []; save: [input: RankingCategoryInput] }>();

const name = ref(category?.name ?? "");
const points = ref<number | null>(category?.points ?? null);

const input = computed(() =>
  name.value.trim() && points.value !== null
    ? { name: name.value.trim(), points: points.value }
    : null,
);

const changed = computed(
  () => input.value?.name !== category?.name || input.value?.points !== category?.points,
);

const submit = () => {
  if (input.value && changed.value) {
    emit("save", input.value);
  }
};
</script>

<template>
  <form
    class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]"
    @submit.prevent="submit"
  >
    <SFormField
      :label="category ? $t('page.ranking.categories.name') : $t('page.ranking.categories.newName')"
      class="col-span-full sm:col-span-1"
    >
      <SInput v-model="name" :maxlength="80" autocomplete="off" class="w-full" />
    </SFormField>
    <SFormField :label="$t('page.ranking.categories.points')" class="min-w-0">
      <SInputNumber v-model="points" :min="0" :max="10_000" class="w-full" />
    </SFormField>
    <div class="flex items-center justify-end gap-1">
      <SButton
        type="submit"
        size="sm"
        :variant="category ? 'secondary' : 'primary'"
        :label="category ? $t('page.ranking.save') : $t('page.ranking.categories.add')"
        :disabled="saving || !input || !changed"
      />
      <SButton
        v-if="category"
        type="button"
        variant="tertiary"
        danger
        size="sm"
        icon="i-fluent-delete-24-regular"
        :aria-label="$t('page.ranking.categories.delete.label', { name: category.name })"
        :disabled="saving"
        @click="emit('remove')"
      />
    </div>
  </form>
</template>
