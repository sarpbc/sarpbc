<script lang="ts" setup>
import { CAREER_BACKGROUNDS, CAREER_COUNTRIES, CAREER_REGIONS, CAREER_ROLES } from "~/types/career";
import type {
  CareerBackground,
  CareerCountry,
  CareerRegion,
  CareerRole,
  CareerStats,
  OnboardingStep,
} from "~/types/career";
import { getBackgroundBaseStats, getRoleDelta } from "~/utils/career/stats";

const { step, playerName, region, country, role, background } = defineProps<{
  step: OnboardingStep;
  playerName: string;
  region: CareerRegion | null;
  country: CareerCountry | null;
  role: CareerRole | null;
  background: CareerBackground | null;
}>();

const emit = defineEmits<{
  "update:playerName": [value: string];
  "update:step": [value: OnboardingStep];
  selectRegion: [value: CareerRegion];
  selectCountry: [value: CareerCountry];
  selectRole: [value: CareerRole];
  selectBackground: [value: CareerBackground];
  complete: [];
}>();

const { t } = useI18n();
const countryName = useCountryName();

const roleItems = computed(() =>
  CAREER_ROLES.map((value) => ({
    description: t(`page.game.career.onboarding.roles.${value}.description`),
    label: t(`page.game.career.onboarding.roles.${value}.label`),
    selected: role === value,
    value,
  })),
);

const backgroundItems = computed(() =>
  CAREER_BACKGROUNDS.map((value) => ({
    description: t(`page.game.career.onboarding.backgrounds.${value}.description`),
    label: t(`page.game.career.onboarding.backgrounds.${value}.label`),
    selected: background === value,
    value,
  })),
);

const roleDeltas: Record<string, Partial<CareerStats>> = Object.fromEntries(
  CAREER_ROLES.map((value) => [value, getRoleDelta(value)]),
);

const backgroundStats: Record<string, CareerStats> = Object.fromEntries(
  CAREER_BACKGROUNDS.map((value) => [value, getBackgroundBaseStats(value)]),
);

const recapRows = computed(() => [
  { key: "name", value: playerName },
  { key: "region", value: region ? t(`page.game.career.onboarding.regions.${region}`) : "" },
  { key: "country", value: country ? countryName(country) : "" },
  { key: "role", value: role ? t(`page.game.career.onboarding.roles.${role}.label`) : "" },
  {
    key: "background",
    value: background ? t(`page.game.career.onboarding.backgrounds.${background}.label`) : "",
  },
]);

const localName = computed({
  get: () => playerName,
  set: (value: string) => emit("update:playerName", value),
});

const nameInput = useTemplateRef("nameInput");

watch(
  () => step,
  (value) => {
    if (value === "intro") {
      void nextTick(() => nameInput.value?.focus());
    }
  },
  { immediate: true },
);

const countriesForRegion = computed<readonly CareerCountry[]>(() =>
  region ? CAREER_COUNTRIES[region] : [],
);

const onIntroNext = () => {
  if (playerName.trim()) {
    emit("update:step", "region");
  }
};

const chooseRegion = (value: CareerRegion) => {
  emit("selectRegion", value);
  emit("update:step", "country");
};

const chooseCountry = (value: CareerCountry) => {
  emit("selectCountry", value);
  emit("update:step", "role");
};

const chooseRole = (value: string) => {
  const match = CAREER_ROLES.find((option) => option === value);

  if (match) {
    emit("selectRole", match);
    emit("update:step", "background");
  }
};

const chooseBackground = (value: string) => {
  const match = CAREER_BACKGROUNDS.find((option) => option === value);

  if (match) {
    emit("selectBackground", match);
    emit("update:step", "recap");
  }
};
</script>

<template>
  <div class="flex flex-col gap-6">
    <div v-if="step === 'intro'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.introTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.introBody") }}</p>
      </div>
      <form class="mx-auto flex w-full max-w-xs flex-col gap-4" @submit.prevent="onIntroNext">
        <SFormField class="w-full" :label="t('page.game.career.onboarding.playerNameLabel')">
          <SInput
            ref="nameInput"
            v-model="localName"
            class="w-full"
            :placeholder="t('page.game.career.onboarding.playerNamePlaceholder')"
            maxlength="24"
            autocomplete="nickname"
            spellcheck="false"
          />
        </SFormField>
        <SButton type="submit" block :disabled="!playerName.trim()">
          {{ t("page.game.career.onboarding.next") }}
        </SButton>
      </form>
    </div>

    <div v-else-if="step === 'region'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.regionTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.regionBody") }}</p>
      </div>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <SButton
          v-for="regionOption in CAREER_REGIONS"
          :key="regionOption"
          variant="secondary"
          class="selectable"
          :aria-pressed="region === regionOption"
          @click="chooseRegion(regionOption)"
        >
          {{ t(`page.game.career.onboarding.regions.${regionOption}`) }}
        </SButton>
      </div>
    </div>

    <div v-else-if="step === 'country'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.countryTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.countryBody") }}</p>
      </div>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <SButton
          v-for="countryOption in countriesForRegion"
          :key="countryOption"
          variant="secondary"
          class="selectable"
          :aria-pressed="country === countryOption"
          @click="chooseCountry(countryOption)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <FlagIcon :nationality="countryOption" class="shrink-0" />
            <span class="truncate">
              {{ countryName(countryOption) }}
            </span>
          </span>
        </SButton>
      </div>
    </div>

    <div v-else-if="step === 'role'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.roleTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.roleBody") }}</p>
      </div>
      <SActionList :items="roleItems" @select="chooseRole">
        <template #trailing="{ item }">
          <CareerStatPreview :stats="roleDeltas[item.value] ?? {}" signed />
        </template>
      </SActionList>
    </div>

    <div v-else-if="step === 'background'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.backgroundTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.backgroundBody") }}</p>
      </div>
      <SActionList :items="backgroundItems" @select="chooseBackground">
        <template #trailing="{ item }">
          <CareerStatPreview :stats="backgroundStats[item.value] ?? {}" />
        </template>
      </SActionList>
    </div>

    <div v-else-if="step === 'recap'" class="flex flex-col gap-4">
      <div class="space-y-2 text-center">
        <h2 class="text-lg font-medium tracking-tight">
          {{ t("page.game.career.onboarding.recapTitle") }}
        </h2>
        <p class="text-sm text-muted">{{ t("page.game.career.onboarding.recapBody") }}</p>
      </div>
      <dl class="overflow-hidden rounded-control border border-default text-sm">
        <div
          v-for="(row, index) in recapRows"
          :key="row.key"
          class="flex h-row-dense items-center justify-between gap-4 px-3"
          :class="index > 0 && 'row-separator'"
        >
          <dt class="text-muted">{{ t(`page.game.career.onboarding.recap.${row.key}`) }}</dt>
          <dd class="flex min-w-0 items-center gap-2 font-medium text-highlighted">
            <FlagIcon v-if="row.key === 'country'" :nationality="country" class="shrink-0" />
            <span class="truncate">{{ row.value }}</span>
          </dd>
        </div>
      </dl>
      <div class="flex justify-end">
        <SButton
          trailing-icon="i-lucide-arrow-right"
          class="justify-center max-sm:h-11 max-sm:w-full"
          @click="emit('complete')"
        >
          {{ t("page.game.career.onboarding.startCareer") }}
        </SButton>
      </div>
    </div>
  </div>
</template>
