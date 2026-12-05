<script lang="ts" setup>
import type { EntityTrophyListItem } from "~/types/entity";
import type { Player } from "@sarpbc/types";
import { resolvePlayerNationalityDemonym } from "~/utils/player-nationality-demonym";
import { buildFaqPage } from "~/utils/structuredData/faq-page";
import { formatTrophyHighlightNames } from "~/utils/trophy-highlights";

const { player, trophies } = defineProps<{
  player: Player;
  trophies: EntityTrophyListItem[];
}>();

const { t, te } = useI18n();
const { setJsonLd } = useStructuredData();

const faqItems = computed(() => {
  const { name } = player;
  const teamName = player.team?.name;
  const demonym = resolvePlayerNationalityDemonym(player.nationality, te, t);

  const whoAnswerText = () => {
    if (teamName && demonym) {
      return t("page.player.slug.faq.who.answerWithTeam", {
        name,
        nationality: demonym,
        team: teamName,
      });
    }

    if (teamName) {
      return t("page.player.slug.faq.who.answerWithTeamGeneric", { name, team: teamName });
    }

    if (demonym) {
      return t("page.player.slug.faq.who.answerFreeAgent", { name, nationality: demonym });
    }

    return t("page.player.slug.faq.who.answerFreeAgentGeneric", { name });
  };

  const whoAnswer = whoAnswerText();

  const trophyAnswer =
    trophies.length > 0
      ? t("page.player.slug.faq.trophies.answerWithWins", {
          count: trophies.length,
          name,
          titles: formatTrophyHighlightNames(trophies),
        })
      : t("page.player.slug.faq.trophies.answerNone", { name });

  const items = [
    {
      answer: whoAnswer,
      question: t("page.player.slug.faq.who.question", { name }),
    },
  ];

  if (player.birthday) {
    items.push({
      answer: t("page.player.slug.faq.age.answerWithAge", {
        age: getAgeFromBirthday(new Date(player.birthday)),
        name,
      }),
      question: t("page.player.slug.faq.age.question", { name }),
    });
  }

  items.push({
    answer: trophyAnswer,
    question: t("page.player.slug.faq.trophies.question", { name }),
  });

  return items;
});

const faqJsonLd = computed(() => buildFaqPage(faqItems.value));

setJsonLd("ld-json-player-faq", faqJsonLd);

const headingId = "player-faq-title";
</script>

<template>
  <section :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <h2 :id="headingId">
          {{ t("page.player.slug.faq.title") }}
        </h2>
      </template>
      <SAccordion
        :items="faqItems.map((item) => ({ content: item.answer, label: item.question }))"
      />
    </HubRail>
  </section>
</template>
