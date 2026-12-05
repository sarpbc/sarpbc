<script lang="ts" setup>
import { AirRiddleResultEnum } from "~/enums/airriddle-result.enum";

const {
  letter = "",
  result = null,
  variant = "filled",
  revealDelay = null,
  compact = false,
} = defineProps<{
  letter?: string;
  result?: AirRiddleResultEnum | null;
  variant?: "empty" | "current" | "filled" | "answer";
  revealDelay?: number | null;
  compact?: boolean;
}>();

const { t } = useI18n();

const tileClass = computed(() => {
  switch (result) {
    case AirRiddleResultEnum.CORRECT: {
      return "border-transparent bg-green-bg text-green-text";
    }

    case AirRiddleResultEnum.MISPLACED: {
      return "border-transparent bg-amber-bg text-amber-text";
    }

    case AirRiddleResultEnum.INCORRECT: {
      return "border-transparent text-dimmed";
    }

    default: {
      if (variant === "answer") {
        return "border-green-border text-green-text";
      }

      return variant === "current" && letter
        ? "border-accented text-highlighted"
        : "border-default text-dimmed";
    }
  }
});

const resultLabel = computed(() => {
  switch (result) {
    case AirRiddleResultEnum.CORRECT: {
      return t("page.game.airriddle.result.correct");
    }

    case AirRiddleResultEnum.MISPLACED: {
      return t("page.game.airriddle.result.misplaced");
    }

    case AirRiddleResultEnum.INCORRECT: {
      return t("page.game.airriddle.result.incorrect");
    }

    default: {
      return null;
    }
  }
});

const displayLetter = computed(() => letter.toUpperCase());
</script>

<template>
  <div
    class="flex aspect-square w-full min-w-0 items-center justify-center rounded-control border font-mono font-medium tabular-nums select-none"
    :class="[
      tileClass,
      compact ? 'text-sm' : 'text-base sm:text-2xl',
      revealDelay !== undefined && 'tile-reveal',
    ]"
    :style="revealDelay !== undefined ? { animationDelay: `${revealDelay}ms` } : undefined"
  >
    <span aria-hidden="true">{{ displayLetter }}</span>
    <span v-if="resultLabel" class="sr-only">{{ displayLetter }}, {{ resultLabel }}</span>
  </div>
</template>

<style scoped>
.tile-reveal {
  animation: tile-reveal var(--duration-normal) var(--ease-emphasized) backwards;
}

@keyframes tile-reveal {
  from {
    transform: rotateX(90deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tile-reveal {
    animation-name: tile-fade;
  }

  @keyframes tile-fade {
    from {
      opacity: 0;
    }
  }
}
</style>
