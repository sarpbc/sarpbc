<script lang="ts" setup>
import CareerMenu from "~/components/career/Menu.vue";
import CareerPhaseView from "~/components/career/CareerPhaseView.vue";
import CareerEnd from "~/components/career/CareerEnd.vue";
import { encodeCareerResultForShare } from "~/composables/use-career-storage";
import { useCareerSimulator } from "~/composables/use-career-simulator";

await useCareerMessages();

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const localePath = useLocalePath();

const sim = useCareerSimulator();

const {
  state,
  hydrated,
  canContinue,
  continueName,
  hydrate,
  resetCareer,
  startOnboarding,
  continueFromMenu,
  returnToMenu,
} = sim;

onMounted(() => {
  hydrate();
});

setPageSeo({
  description: t("page.game.career.seo.description"),
  title: t("page.game.career.seo.title"),
});

const handleShare = () => {
  if (!state.value.result) {
    return;
  }

  const encoded = encodeCareerResultForShare(state.value.result);
  const url = `${window.location.origin}${localePath(`/game/career/${state.value.result.id}`)}?d=${encoded}`;
  void navigator.clipboard.writeText(url);
};

const handlePlayAgain = () => {
  resetCareer();
};

type PendingConfirm = "abandon" | "newCareer";

const pendingConfirm = ref<PendingConfirm | undefined>(undefined);

const confirmOpen = computed({
  get: () => pendingConfirm.value !== undefined,
  set: (open) => {
    if (!open) {
      pendingConfirm.value = undefined;
    }
  },
});

const confirmCopy = computed(() => {
  switch (pendingConfirm.value) {
    case "abandon": {
      return {
        action: t("page.game.career.actions.abandon"),
        description: t("page.game.career.actions.abandonConfirmBody"),
        title: t("page.game.career.actions.abandonConfirm"),
      };
    }

    case "newCareer": {
      return {
        action: t("page.game.career.menu.newCareer"),
        description: t("page.game.career.menu.newCareerConfirmBody"),
        title: t("page.game.career.menu.newCareerConfirm"),
      };
    }

    case undefined: {
      return { action: "", description: "", title: "" };
    }

    default: {
      const exhaustive: never = pendingConfirm.value;

      return exhaustive;
    }
  }
});

const handleAbandon = () => {
  pendingConfirm.value = "abandon";
};

const handleNewCareer = () => {
  if (canContinue.value) {
    pendingConfirm.value = "newCareer";

    return;
  }

  startOnboarding();
};

const confirmPending = () => {
  const confirmed = pendingConfirm.value;
  pendingConfirm.value = undefined;

  if (confirmed === "abandon") {
    returnToMenu();
  } else if (confirmed === "newCareer") {
    startOnboarding();
  }
};

const handleContinue = () => {
  continueFromMenu();
};
</script>

<template>
  <section class="flex w-full flex-1 flex-col gap-4">
    <CareerPhaseView
      v-if="hydrated && state.phase !== 'menu' && state.phase !== 'career_end'"
      @share="handleShare"
      @play-again="handlePlayAgain"
      @abandon="handleAbandon"
    />

    <CareerMenu
      v-else-if="!hydrated || state.phase === 'menu'"
      :ready="hydrated"
      :can-continue="canContinue"
      :continue-name="continueName"
      @new-career="handleNewCareer"
      @continue="handleContinue"
    />

    <div v-else-if="state.result" class="mx-auto w-full max-w-xl py-8">
      <CareerEnd :result="state.result" @share="handleShare" @play-again="handlePlayAgain" />
    </div>

    <SModal v-model:open="confirmOpen" :title="confirmCopy.title">
      <template #body>
        <p class="text-sm text-muted text-pretty">{{ confirmCopy.description }}</p>
      </template>
      <template #footer>
        <SButton variant="secondary" :label="t('common.cancel')" @click="confirmOpen = false" />
        <SButton danger :label="confirmCopy.action" @click="confirmPending" />
      </template>
    </SModal>
  </section>
</template>
