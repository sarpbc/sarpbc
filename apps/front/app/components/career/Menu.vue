<script lang="ts" setup>
defineProps<{
  ready: boolean;
  canContinue: boolean;
  continueName: string;
}>();

const emit = defineEmits<{
  newCareer: [];
  continue: [];
}>();

const { t } = useI18n();

const FEATURES = [
  { icon: "i-fluent-trophy-24-regular", key: "competitions" },
  { icon: "i-fluent-chat-multiple-24-regular", key: "decisions" },
  { icon: "i-fluent-arrow-swap-24-regular", key: "transfers" },
  { icon: "i-fluent-data-bar-vertical-24-regular", key: "rankings" },
] as const;
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col items-center gap-8 pt-6 pb-8 md:pt-16">
    <div class="flex flex-col items-center gap-4 text-center">
      <span class="flex size-14 items-center justify-center rounded-control bg-muted">
        <Icon
          name="i-fluent-trophy-24-regular"
          class="size-7 text-highlighted"
          aria-hidden="true"
        />
      </span>
      <div class="flex flex-col items-center gap-2">
        <h1 class="text-3xl font-medium tracking-tight text-highlighted text-balance md:text-4xl">
          {{ t("page.game.career.menu.heading") }}
        </h1>
        <p class="max-w-lg text-muted text-balance">
          {{ t("page.game.career.menu.tagline") }}
        </p>
      </div>
    </div>

    <div class="flex min-h-16 w-full flex-col items-center gap-2">
      <template v-if="ready">
        <div class="flex w-full flex-col justify-center gap-2 sm:flex-row">
          <SButton v-if="canContinue" class="justify-center max-sm:h-11" @click="emit('continue')">
            {{ t("page.game.career.menu.continue") }}
          </SButton>
          <SButton
            :variant="canContinue ? 'secondary' : 'primary'"
            class="justify-center max-sm:h-11"
            @click="emit('newCareer')"
          >
            {{ t("page.game.career.menu.newCareer") }}
          </SButton>
        </div>
        <p v-if="canContinue && continueName" class="text-xs text-muted">
          {{ continueName }}
        </p>
      </template>
      <SSkeleton v-else class="h-11 w-full sm:h-7 sm:w-36" />
    </div>

    <ul class="grid w-full gap-3 sm:grid-cols-2">
      <li
        v-for="feature in FEATURES"
        :key="feature.key"
        class="flex gap-3 rounded-control border border-default p-4"
      >
        <Icon :name="feature.icon" class="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
        <div class="flex min-w-0 flex-col gap-1">
          <p class="text-sm font-medium text-highlighted">
            {{ t(`page.game.career.menu.features.${feature.key}.title`) }}
          </p>
          <p class="text-xs text-muted text-pretty">
            {{ t(`page.game.career.menu.features.${feature.key}.description`) }}
          </p>
        </div>
      </li>
    </ul>

    <CareerFaqSection />
  </div>
</template>
