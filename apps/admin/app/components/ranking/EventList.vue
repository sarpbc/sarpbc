<script lang="ts" setup>
import type { RankingCategory, RankingEvent } from "@sarpbc/types";

const NOT_COUNTED = "none";

const { categories } = defineProps<{
  categories: RankingCategory[];
  events: RankingEvent[];
  saving: boolean;
}>();

const emit = defineEmits<{ classify: [eventId: string, categoryId: string | null] }>();

const { t } = useI18n();
const dateFormat = useDateFormatter({ dateStyle: "medium" });

const options = computed(() => [
  { label: t("page.ranking.events.notCounted"), value: NOT_COUNTED },
  ...categories.map(({ id, name, points }) => ({
    label: t("page.ranking.events.category", { name, points }),
    value: id,
  })),
]);
</script>

<template>
  <ul class="flex flex-col divide-y divide-default">
    <li
      v-for="event in events"
      :key="event.id"
      class="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center"
    >
      <div class="flex min-w-0 flex-col gap-1">
        <span class="text-sm font-medium" translate="no">{{ event.name }}</span>
        <span class="text-sm text-muted">{{ dateFormat.format(new Date(event.endAt)) }}</span>
        <span v-if="event.missingRosters.length > 0" class="text-sm text-warning">
          {{ $t("page.ranking.events.missingRosters", { teams: event.missingRosters.join(", ") }) }}
        </span>
      </div>
      <SSelect
        :model-value="event.categoryId ?? NOT_COUNTED"
        :items="options"
        :disabled="saving"
        :aria-label="$t('page.ranking.events.categoryOf', { name: event.name })"
        class="w-full"
        @update:model-value="emit('classify', event.id, $event === NOT_COUNTED ? null : $event)"
      />
    </li>
  </ul>
</template>
