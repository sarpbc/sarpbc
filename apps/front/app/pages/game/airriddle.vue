<script lang="ts" setup>
import { useMediaQuery } from "@vueuse/core";
import type { AirRiddleAnswer } from "@sarpbc/types";
import * as z from "zod";
import AirRiddleHowToPlayPopover from "~/components/airriddle/HowToPlayPopover.vue";
import AirRiddleEndBar from "~/components/airriddle/EndBar.vue";
import AirRiddleKeyboard from "~/components/airriddle/Keyboard.vue";
import AirRiddleReveal from "~/components/airriddle/Reveal.vue";
import AirRiddleTile from "~/components/airriddle/Tile.vue";
import { AirRiddleResultEnum } from "~/enums/airriddle-result.enum";
import { deriveAirRiddleLetterStatuses } from "~/utils/air-riddle-letter-status";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const posthog = usePostHog();

interface GameAttempt {
  letters: string[];
  results?: AirRiddleResultEnum[];
}

interface GameState {
  targetLength: number;
  attempts: GameAttempt[];
  isWon: boolean;
  isGameOver: boolean;
}

const loading = ref(true);
const submitting = ref(false);
const error = ref<undefined | string>(undefined);
const revealedAttempt = ref<number | undefined>(undefined);
const REVEAL_STAGGER_MS = 60;
const answer = ref<AirRiddleAnswer | undefined>(undefined);
const hiddenInputRef = useTemplateRef("hiddenInputRef");
const isMobile = useMediaQuery("(max-width: 639px)");

const gameState = reactive<GameState>({
  attempts: [],
  isGameOver: false,
  isWon: false,
  targetLength: 0,
});

const targetLength = computed(() => gameState.targetLength);

const { currentGuess, canSubmit, appendToGuess, removeFromGuess, clearGuess, setGuess } =
  useAirRiddleGuess(targetLength);

const canType = computed(
  () =>
    !loading.value &&
    gameState.targetLength > 0 &&
    !gameState.isWon &&
    !gameState.isGameOver &&
    !submitting.value,
);

const statusMessage = computed(() => {
  if (gameState.isWon) {
    return t(
      "page.game.airriddle.guessedInAttempts",
      { attempts: gameState.attempts.length },
      gameState.attempts.length,
    );
  }

  if (gameState.isGameOver) {
    return t("page.game.airriddle.playersNameWas", { name: answer.value?.name });
  }

  return t("page.game.airriddle.attemptsLeft", {
    current: gameState.attempts.length,
    max: AIR_RIDDLE_MAX_ATTEMPTS,
  });
});

const emptyRows = computed(() => {
  if (gameState.isWon || gameState.isGameOver) {
    return 0;
  }

  return Math.max(0, AIR_RIDDLE_MAX_ATTEMPTS - gameState.attempts.length - 1);
});

const isOver = computed(() => gameState.isWon || gameState.isGameOver);

const tileSize = computed(() => {
  if (isOver.value) {
    return isMobile.value ? "2.25rem" : "2.5rem";
  }

  return isMobile.value ? "2.75rem" : "3.5rem";
});

const tileGridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${Math.max(targetLength.value, 1)}, minmax(0, ${tileSize.value}))`,
}));

const letterStatuses = computed(() => deriveAirRiddleLetterStatuses(gameState.attempts));

const focusHiddenInput = () => {
  if (isMobile.value || !canType.value) {
    return;
  }

  nextTick(() => {
    hiddenInputRef.value?.focus();
  });
};

const onKeyboardLetter = (letter: string) => {
  appendToGuess(letter);
  error.value = undefined;
};

const onKeyboardBackspace = () => {
  removeFromGuess();
  error.value = undefined;
};

const onPaste = (event: ClipboardEvent) => {
  if (isMobile.value || !canType.value) {
    return;
  }

  const active = document.activeElement;
  const tag = active?.tagName;

  if (tag === "INPUT" || tag === "TEXTAREA" || active?.getAttribute("contenteditable") === "true") {
    return;
  }

  event.preventDefault();
  appendToGuess(event.clipboardData?.getData("text") ?? "");
  error.value = undefined;
};

const persistGameState = () => {
  if (gameState.targetLength <= 0) {
    return;
  }

  saveAirRiddleStoredState({
    answer: answer.value,
    attempts: gameState.attempts,
    isGameOver: gameState.isGameOver,
    isWon: gameState.isWon,
    targetLength: gameState.targetLength,
  });
};

const restoreGameState = (length: number) => {
  const stored = loadAirRiddleStoredState();

  if (!stored || stored.targetLength !== length) {
    return;
  }

  gameState.attempts = stored.attempts;
  gameState.isWon = stored.isWon;
  gameState.isGameOver = stored.isGameOver;
  answer.value = stored.answer;
};

const loadTodayRiddle = async () => {
  loading.value = true;

  try {
    const length = await getTodayAirRiddleLength();
    gameState.targetLength = length;

    if (length > 0) {
      restoreGameState(length);
    }
  } catch (loadError) {
    console.error("Failed to initialize game:", loadError);
  } finally {
    loading.value = false;
    focusHiddenInput();
  }
};

watch(isMobile, () => {
  focusHiddenInput();
});

watch(canType, (value) => {
  if (value) {
    focusHiddenInput();
  }
});

const submitGuess = async () => {
  if (!canSubmit.value || submitting.value) {
    return;
  }

  submitting.value = true;

  try {
    const results = await guessAirRiddle(
      currentGuess.value,
      gameState.attempts.length === AIR_RIDDLE_MAX_ATTEMPTS - 1,
    );

    error.value = undefined;

    if (results.error) {
      error.value = results.error;

      return;
    }

    if (results.answer !== undefined) {
      answer.value = results.answer;
    }

    gameState.attempts.push({
      letters: currentGuess.value.split(""),
      results: results.result,
    });
    revealedAttempt.value = gameState.attempts.length - 1;

    const isCorrect = results.result.every(
      (result: AirRiddleResultEnum) => result === AirRiddleResultEnum.CORRECT,
    );

    posthog?.capture("airriddle_guess_submitted", {
      attempt_number: gameState.attempts.length,
    });

    if (isCorrect) {
      gameState.isWon = true;
      posthog?.capture("airriddle_game_won", { attempts: gameState.attempts.length });
    } else if (gameState.attempts.length >= AIR_RIDDLE_MAX_ATTEMPTS) {
      gameState.isGameOver = true;
      posthog?.capture("airriddle_game_lost", { attempts: gameState.attempts.length });
    }

    clearGuess();
    persistGameState();
  } catch (submitError) {
    console.error("Failed to submit guess:", submitError);
    error.value = "submitFailed";
  } finally {
    submitting.value = false;
    focusHiddenInput();
  }
};

useAgentTool(
  defineAgentTool({
    annotations: { consequentialHint: true },
    description:
      "Try a player name in today's Air Riddle, the daily game where the user finds a Rocket League player in a few attempts. Use when the user tells you which name to try; each try uses one of their attempts.",
    input: z.object({
      name: z.string().trim().min(1).describe("The player name to try, as long as today's answer."),
    }),
    name: "guess_air_riddle",
  }),
  {
    enabled: canType,
    execute: async ({ name }) => {
      setGuess(name);

      if (!canSubmit.value) {
        throw new Error(`Today's answer has ${gameState.targetLength} characters.`);
      }

      await submitGuess();

      if (error.value) {
        throw new Error(t(`page.game.airriddle.${error.value}`));
      }

      return {
        letters: gameState.attempts.at(-1)?.results,
        status: statusMessage.value,
      };
    },
  },
);

const onPhysicalKeydown = (event: KeyboardEvent) => {
  if (isMobile.value || !canType.value) {
    return;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    submitGuess();

    return;
  }

  if (event.key === "Backspace") {
    event.preventDefault();
    removeFromGuess();
    error.value = undefined;

    return;
  }

  if (event.key.length === 1 && /^[a-zA-Z0-9 ]$/u.test(event.key)) {
    event.preventDefault();
    appendToGuess(event.key);
    error.value = undefined;
  }
};

setPageSeo({
  description: t("page.game.airriddle.seo.description"),
  title: t("page.game.airriddle.seo.title"),
});

onMounted(() => {
  window.addEventListener("keydown", onPhysicalKeydown);
  window.addEventListener("paste", onPaste);
  void loadTodayRiddle();
});

onUnmounted(() => {
  window.removeEventListener("keydown", onPhysicalKeydown);
  window.removeEventListener("paste", onPaste);
});
</script>

<template>
  <section class="flex w-full flex-col gap-4">
    <HubCrossCard class="min-h-row-header">
      <div class="flex w-full items-center justify-center py-3 text-center">
        <h1 class="text-xl font-medium tracking-tight">
          {{ t("page.game.airriddle.title") }}
        </h1>
      </div>
    </HubCrossCard>

    <HubCard v-if="loading" class="relative h-row-snap w-full p-6">
      <div class="absolute right-3 top-3" @click.stop>
        <AirRiddleHowToPlayPopover />
      </div>
      <div class="flex flex-col items-center gap-6">
        <SSkeleton class="h-4 w-40" />
        <div class="inline-flex flex-col gap-1.5">
          <div class="inline-grid grid-cols-6 gap-1.5">
            <SSkeleton v-for="index in 6" :key="index" class="size-11 rounded-control sm:size-14" />
          </div>
          <div class="inline-grid grid-cols-6 gap-1.5">
            <SSkeleton
              v-for="index in 6"
              :key="`row-${index}`"
              class="size-11 rounded-control sm:size-14"
            />
          </div>
        </div>
        <p class="text-sm text-muted">
          {{ t("page.game.airriddle.loadingChallenge") }}
        </p>
      </div>
    </HubCard>

    <template v-else-if="gameState.targetLength > 0">
      <HubCard
        class="relative flex h-row-snap w-full flex-col p-4 sm:p-6"
        @click="focusHiddenInput"
      >
        <div class="absolute right-3 top-3" @click.stop>
          <AirRiddleHowToPlayPopover />
        </div>
        <!-- native-control: off-screen field that captures the game keyboard -->
        <input
          v-if="!isMobile"
          ref="hiddenInputRef"
          type="text"
          class="sr-only outline-none focus:outline-none"
          readonly
          :value="currentGuess"
          :aria-label="t('page.game.airriddle.enterGuess')"
          tabindex="-1"
        />

        <div class="flex min-h-0 flex-1 flex-col items-center justify-between gap-6">
          <div class="w-full text-center" aria-live="polite" aria-atomic="true">
            <AirRiddleReveal
              v-if="isOver && answer"
              :answer
              :won="gameState.isWon"
              :attempts="gameState.attempts.length"
            />
            <p v-else-if="isOver" class="text-sm text-muted">{{ statusMessage }}</p>
            <div v-else>
              <p class="text-sm font-medium text-muted tabular-nums">
                {{ statusMessage }}
              </p>
              <p class="mt-1 text-xs text-muted">
                {{ t("page.game.airriddle.subtitle") }}
              </p>
              <p v-if="!isMobile" class="mt-1 text-xs text-muted">
                {{ t("page.game.airriddle.desktopHint") }}
              </p>
            </div>
          </div>

          <div class="relative flex w-full justify-center">
            <p
              v-if="error"
              class="pointer-events-none absolute inset-x-0 bottom-full z-10 flex justify-center"
              role="alert"
            >
              <span
                class="rounded-control border border-red-border bg-red-bg px-3 py-1 text-sm text-red-text"
              >
                {{ t(`page.game.airriddle.${error}`) }}
              </span>
            </p>
            <div class="flex w-full max-w-fit flex-col gap-1.5">
              <div
                v-for="(attempt, attemptIndex) in gameState.attempts"
                :key="attemptIndex"
                class="grid gap-1.5"
                :style="tileGridStyle"
              >
                <AirRiddleTile
                  v-for="(letter, letterIndex) in attempt.letters"
                  :key="`${attemptIndex}-${letterIndex}`"
                  :compact="isOver"
                  :letter="letter"
                  :result="attempt.results?.[letterIndex]"
                  :reveal-delay="
                    attemptIndex === revealedAttempt ? letterIndex * REVEAL_STAGGER_MS : undefined
                  "
                />
              </div>

              <div
                v-if="gameState.isGameOver && !gameState.isWon && answer"
                class="grid gap-1.5"
                :style="tileGridStyle"
                role="img"
                :aria-label="t('page.game.airriddle.answerRow', { name: answer.name })"
              >
                <AirRiddleTile
                  v-for="(letter, letterIndex) in answer.name.toUpperCase().split('')"
                  :key="`answer-${letterIndex}`"
                  variant="answer"
                  compact
                  :letter="letter"
                />
              </div>

              <div v-if="!isOver" class="grid gap-1.5" :style="tileGridStyle">
                <AirRiddleTile
                  v-for="letterIndex in gameState.targetLength"
                  :key="`current-${letterIndex}`"
                  variant="current"
                  :letter="currentGuess[letterIndex - 1] ?? ''"
                />
              </div>

              <div
                v-for="rowIndex in emptyRows"
                :key="`empty-${rowIndex}`"
                class="grid gap-1.5"
                :style="tileGridStyle"
              >
                <AirRiddleTile
                  v-for="letterIndex in gameState.targetLength"
                  :key="`empty-${rowIndex}-${letterIndex}`"
                  variant="empty"
                />
              </div>
            </div>
          </div>

          <AirRiddleEndBar
            v-if="isOver"
            :attempts="gameState.attempts.map((attempt) => attempt.results)"
            :won="gameState.isWon"
          />

          <div v-if="isMobile && !isOver" class="w-full">
            <AirRiddleKeyboard
              :disabled="!canType"
              :can-submit="canSubmit"
              :loading="submitting"
              :letter-statuses="letterStatuses"
              @letter="onKeyboardLetter"
              @backspace="onKeyboardBackspace"
              @submit="submitGuess"
            />
          </div>
        </div>
      </HubCard>
    </template>

    <HubCard v-else class="relative flex min-h-row-stack h-row-grid w-full items-center">
      <div class="absolute right-3 top-3" @click.stop>
        <AirRiddleHowToPlayPopover />
      </div>
      <SErrorState :message="t('page.game.airriddle.failedToLoad')" @retry="loadTodayRiddle()" />
    </HubCard>
  </section>
</template>
