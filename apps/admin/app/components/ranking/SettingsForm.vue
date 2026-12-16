<script lang="ts" setup>
import type { RankingSettings } from "@sarpbc/types";

const { settings } = defineProps<{ settings: RankingSettings; saving: boolean }>();

const emit = defineEmits<{ save: [settings: RankingSettings] }>();

const { t } = useI18n();

const SHARES = [
  "firstShare",
  "secondShare",
  "topFourShare",
  "topEightShare",
  "topSixteenShare",
  "partialRosterShare",
] as const satisfies (keyof RankingSettings)[];

const MONTHS = ["fullMonths", "expiryMonths"] as const satisfies (keyof RankingSettings)[];

const draft = reactive<Record<keyof RankingSettings, number | null>>({ ...settings });

const complete = (values: typeof draft): values is RankingSettings =>
  Object.values(values).every((value) => value !== null);

const monthsError = computed(() =>
  draft.fullMonths !== null && draft.expiryMonths !== null && draft.expiryMonths <= draft.fullMonths
    ? t("page.ranking.settings.monthsInvalid")
    : undefined,
);

const changed = computed(() =>
  [...SHARES, ...MONTHS].some((field) => draft[field] !== settings[field]),
);

const submit = () => {
  if (complete(draft) && !monthsError.value) {
    emit("save", { ...draft });
  }
};
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <SFormField
        v-for="field in SHARES"
        :key="field"
        :label="$t(`page.ranking.settings.${field}`)"
      >
        <SInputNumber v-model="draft[field]" :min="0" :max="100" class="w-full" />
      </SFormField>
      <SFormField
        v-for="field in MONTHS"
        :key="field"
        :label="$t(`page.ranking.settings.${field}`)"
        :error="field === 'expiryMonths' ? monthsError : undefined"
      >
        <SInputNumber v-model="draft[field]" :min="0" :max="60" class="w-full" />
      </SFormField>
    </div>
    <div>
      <SButton
        type="submit"
        :label="$t('page.ranking.save')"
        :disabled="saving || !changed || !complete(draft) || !!monthsError"
      />
    </div>
  </form>
</template>
