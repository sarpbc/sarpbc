<script lang="ts" setup>
import { buildFaqPage } from "~/utils/structuredData/faq-page";

const { t } = useI18n();
const { setJsonLd } = useStructuredData();

const QUESTIONS = ["careerMode", "free", "course", "languages"] as const;

const faqItems = computed(() =>
  QUESTIONS.map((key) => ({
    answer: t(`page.game.career.faq.${key}.answer`),
    question: t(`page.game.career.faq.${key}.question`),
  })),
);

setJsonLd(
  "ld-json-career-faq",
  computed(() => buildFaqPage(faqItems.value)),
);

const headingId = "career-faq-title";
</script>

<template>
  <section :aria-labelledby="headingId" class="flex w-full flex-col gap-3">
    <h2 :id="headingId" class="text-sm font-medium text-highlighted">
      {{ t("page.game.career.faq.title") }}
    </h2>
    <SAccordion :items="faqItems.map((item) => ({ content: item.answer, label: item.question }))" />
  </section>
</template>
