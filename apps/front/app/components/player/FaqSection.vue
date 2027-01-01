<script lang="ts" setup>
import type { EntityTrophyListItem } from "~/types/entity";
import type { Player } from "@sarpbc/types";
import { isStaffContractRole } from "@sarpbc/utils";
import { resolvePlayerNationalityDemonym } from "~/utils/player-nationality-demonym";
import { buildFaqPage } from "~/utils/structuredData/faq-page";
import { trophyHighlightNames } from "~/utils/trophy-highlights";

const { player, trophies } = defineProps<{
  player: Player;
  trophies: EntityTrophyListItem[];
}>();

const { t, te, locale } = useI18n();
const { setJsonLd } = useStructuredData();
const { formatTotals } = usePrizeFormat();

const { data: earningsTotals } = useAsyncData(
  () => `player-faq-earnings-${player.id}`,
  () => getPlayerEarnings(player.id),
  { default: () => [], transform: (earnings) => earnings.totals },
);

const listFormat = computed(() => new Intl.ListFormat(locale.value, { type: "conjunction" }));

const faqItems = computed(() => {
  const { name } = player;
  const teamName = player.team?.name;
  const demonym = resolvePlayerNationalityDemonym(player.nationality, te, t);

  const whoAnswerText = () => {
    if (teamName && isStaffContractRole(player.role)) {
      const params = { name, role: t(`common.contractRoleInline.${player.role}`), team: teamName };

      return demonym
        ? t("page.player.slug.faq.who.answerStaff", { ...params, nationality: demonym })
        : t("page.player.slug.faq.who.answerStaffGeneric", params);
    }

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

  const trophyAnswerText = () => {
    if (trophies.length === 0) {
      return t("page.player.slug.faq.trophies.answerNone", { name });
    }

    const titles = trophyHighlightNames(trophies);
    const params = { count: trophies.length, name, titles: listFormat.value.format(titles) };

    return titles.length === trophies.length
      ? t("page.player.slug.faq.trophies.answerWithWins", params, trophies.length)
      : t("page.player.slug.faq.trophies.answerWithRecentWins", params);
  };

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
    answer: trophyAnswerText(),
    question: t("page.player.slug.faq.trophies.question", { name }),
  });

  const earned = earningsTotals.value.filter(({ amount }) => amount > 0);

  if (earned.length > 0) {
    items.push({
      answer: t("page.player.slug.faq.earnings.answer", {
        amount: listFormat.value.format(formatTotals(earned)),
        name,
      }),
      question: t("page.player.slug.faq.earnings.question", { name }),
    });
  }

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
