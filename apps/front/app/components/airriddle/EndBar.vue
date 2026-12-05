<script lang="ts" setup>
import { fromDate, toCalendarDate, toZoned } from "@internationalized/date";
import { useIntervalFn, useNow } from "@vueuse/core";
import { AirRiddleResultEnum } from "~/enums/airriddle-result.enum";

const { attempts, won } = defineProps<{
  attempts: (AirRiddleResultEnum[] | undefined)[];
  won: boolean;
}>();

const { t } = useI18n();
const toast = useToast();
const localePath = useLocalePath();
const clock = useNow({ scheduler: (tick) => useIntervalFn(tick, 1000) });

const nextRiddle = computed(() => {
  const today = toCalendarDate(fromDate(clock.value, AIR_RIDDLE_TIMEZONE));

  return toZoned(today.add({ days: 1 }), AIR_RIDDLE_TIMEZONE).toDate();
});

const countdown = computed(() => {
  const seconds = Math.max(
    0,
    Math.floor((nextRiddle.value.getTime() - clock.value.getTime()) / 1000),
  );

  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
});

const SQUARES = {
  [AirRiddleResultEnum.CORRECT]: "🟩",
  [AirRiddleResultEnum.MISPLACED]: "🟨",
  [AirRiddleResultEnum.INCORRECT]: "⬛",
} satisfies Record<AirRiddleResultEnum, string>;

const score = computed(() =>
  t("page.game.airriddle.score", {
    attempts: won ? attempts.length : "X",
    max: AIR_RIDDLE_MAX_ATTEMPTS,
  }),
);

const share = async () => {
  const grid = attempts.map((results) => (results ?? []).map((result) => SQUARES[result]).join(""));
  const url = new URL(localePath("/game/airriddle"), window.location.origin).href;

  await navigator.clipboard.writeText(
    [`${t("page.game.airriddle.title")} ${score.value}`, ...grid, url].join("\n"),
  );
  toast.add({ color: "success", title: t("page.game.airriddle.shareCopied") });
};
</script>

<template>
  <div class="flex items-center gap-5 text-xs text-muted">
    <span class="tabular-nums">{{ score }}</span>
    <i18n-t keypath="page.game.airriddle.nextIn" tag="span" scope="global">
      <template #time>
        <ClientOnly>
          <span class="font-medium text-default tabular-nums">{{ countdown }}</span>
        </ClientOnly>
      </template>
    </i18n-t>
    <SButton variant="tertiary" size="sm" :label="$t('page.game.airriddle.share')" @click="share" />
  </div>
</template>
