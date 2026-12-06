<script lang="ts" setup>
import { tournamentStageLabel } from "@sarpbc/utils";

export interface PickedStage {
  id: string;
  label: string;
}

const { title = null, description = null } = defineProps<{
  title?: string | null;
  description?: string | null;
}>();

const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ select: [stage: PickedStage] }>();

const { query, results, searching, searched } = useDebouncedSearch(async (value) => {
  const tournaments = await searchTournaments(value);

  return tournaments.map((tournament): PickedStage => ({
    id: tournament.id,
    label: tournamentStageLabel(tournament),
  }));
});

watch(open, (isOpen) => {
  if (!isOpen) {
    query.value = "";
    results.value = [];
    searched.value = false;
  }
});

const choose = (stage: PickedStage) => {
  open.value = false;
  emit("select", stage);
};
</script>

<template>
  <SModal
    v-model:open="open"
    :title="title ?? $t('page.circuits.picker.title')"
    :description="description ?? $t('page.circuits.picker.hint')"
  >
    <template #body>
      <div class="flex flex-col gap-3">
        <SInput
          v-model="query"
          :loading="searching"
          :placeholder="$t('page.circuits.picker.placeholder')"
          :aria-label="$t('page.circuits.picker.placeholder')"
          icon="i-fluent-search-24-regular"
          autocomplete="off"
          class="w-full"
          autofocus
        />
        <p v-if="searched && results.length === 0" class="text-sm text-muted">
          {{ $t("page.circuits.picker.empty") }}
        </p>
        <ul v-else class="flex flex-col gap-1">
          <li v-for="stage in results" :key="stage.id">
            <SButton
              variant="tertiary"
              block
              class="justify-start"
              :label="stage.label"
              @click="choose(stage)"
            />
          </li>
        </ul>
      </div>
    </template>
  </SModal>
</template>
