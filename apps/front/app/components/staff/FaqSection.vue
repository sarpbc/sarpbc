<script lang="ts" setup>
import type { Player, PlayerContract } from "@sarpbc/types";
import type { EntityTrophyListItem } from "~/types/entity";
import { resolvePlayerNationalityDemonym } from "~/utils/player-nationality-demonym";
import { buildFaqPage } from "~/utils/structuredData/faq-page";
import { trophyHighlightNames } from "~/utils/trophy-highlights";

const { person, staffContracts, playerContracts, trophies } = defineProps<{
  person: Player;
  staffContracts: PlayerContract[];
  playerContracts: PlayerContract[];
  trophies: EntityTrophyListItem[];
}>();

const { t, te, locale } = useI18n();
const { setJsonLd } = useStructuredData();

const listFormat = computed(() => new Intl.ListFormat(locale.value, { type: "conjunction" }));

const teamNames = (contracts: PlayerContract[]) =>
  listFormat.value.format([...new Set(contracts.map(({ team }) => team.name))]);

const faqItems = computed(() => {
  const { name } = person;
  const [latest] = staffContracts;
  const current = staffContracts.find((contract) => !contract.endDate);
  const nationality = resolvePlayerNationalityDemonym(person.nationality, te, t);
  const role = latest ? t(`common.contractRoleInline.${latest.role}`) : "";

  const whoAnswer = () => {
    if (current) {
      const params = {
        name,
        role: t(`common.contractRoleInline.${current.role}`),
        team: current.team.name,
      };

      return nationality
        ? t("page.staff.slug.faq.who.answerWithTeam", { ...params, nationality })
        : t("page.staff.slug.faq.who.answerWithTeamGeneric", params);
    }

    return nationality
      ? t("page.staff.slug.faq.who.answerNoTeam", { name, nationality, role })
      : t("page.staff.slug.faq.who.answerNoTeamGeneric", { name, role });
  };

  const trophyAnswer = () => {
    if (trophies.length === 0) {
      return t("page.staff.slug.faq.trophies.answerNone", { name, role });
    }

    const titles = trophyHighlightNames(trophies);

    const params = {
      count: trophies.length,
      name,
      role,
      titles: listFormat.value.format(titles),
    };

    return titles.length === trophies.length
      ? t("page.staff.slug.faq.trophies.answerWithWins", params, trophies.length)
      : t("page.staff.slug.faq.trophies.answerWithRecentWins", params);
  };

  return [
    { answer: whoAnswer(), question: t("page.player.slug.faq.who.question", { name }) },
    ...(person.birthday
      ? [
          {
            answer: t("page.player.slug.faq.age.answerWithAge", {
              age: getAgeFromBirthday(new Date(person.birthday)),
              name,
            }),
            question: t("page.player.slug.faq.age.question", { name }),
          },
        ]
      : []),
    {
      answer: t("page.staff.slug.faq.teams.answer", { name, teams: teamNames(staffContracts) }),
      question: t("page.staff.slug.faq.teams.question", { name }),
    },
    {
      answer: trophyAnswer(),
      question: t("page.staff.slug.faq.trophies.question", { name, role }),
    },
    ...(playerContracts.length > 0
      ? [
          {
            answer: t("page.staff.slug.faq.playing.answer", {
              name,
              teams: teamNames(playerContracts),
            }),
            question: t("page.staff.slug.faq.playing.question", { name }),
          },
        ]
      : []),
  ];
});

setJsonLd(
  "ld-json-staff-faq",
  computed(() => buildFaqPage(faqItems.value)),
);

const headingId = useId();
</script>

<template>
  <section :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <h2 :id="headingId">{{ t("page.player.slug.faq.title") }}</h2>
      </template>
      <SAccordion
        :items="faqItems.map((item) => ({ content: item.answer, label: item.question }))"
      />
    </HubRail>
  </section>
</template>
