<script lang="ts" setup>
import type { MatchListItem, Player, Team } from "@sarpbc/types";
import { participantName } from "@sarpbc/utils";
import { buildFaqPage } from "~/utils/structuredData/faq-page";

const {
  team,
  players,
  upcomingMatches = [],
  liveMatches = [],
} = defineProps<{
  team: Team;
  players: Player[];
  upcomingMatches?: MatchListItem[];
  liveMatches?: MatchListItem[];
}>();

const { t, locale } = useI18n();
const { setJsonLd } = useStructuredData();

const mediumDate = computed(() => mediumDateFormatter(locale.value));

const opponentName = (match: MatchListItem) => {
  const opponent = (match.participants ?? [])
    .map((participant) => participantName(participant))
    .find((name) => name.length > 0 && name !== team.name);

  return opponent ?? t("page.team.slug.faq.upcoming.unknownOpponent");
};

const formatMatchLine = (match: MatchListItem, live: boolean) => {
  const opponent = opponentName(match);
  const event = match.tournament.event.name;

  if (live) {
    return event
      ? t("page.team.slug.faq.upcoming.matchLiveWithEvent", { event, opponent })
      : t("page.team.slug.faq.upcoming.matchLive", { opponent });
  }

  const date = match.beginAt
    ? mediumDate.value.format(new Date(match.beginAt))
    : t("page.team.slug.faq.upcoming.dateTbd");

  return event
    ? t("page.team.slug.faq.upcoming.matchVsWithEvent", { date, event, opponent })
    : t("page.team.slug.faq.upcoming.matchVs", { date, opponent });
};

const faqItems = computed(() => {
  const { name } = team;

  const rosterAnswer =
    players.length > 0
      ? t("page.team.slug.faq.roster.answerWithPlayers", {
          name,
          players: players.map((player) => player.name).join(", "),
        })
      : t("page.team.slug.faq.roster.answerEmpty", { name });

  const matchLines = [
    ...liveMatches.map((match) => formatMatchLine(match, true)),
    ...upcomingMatches.slice(0, 3).map((match) => formatMatchLine(match, false)),
  ];

  const upcomingAnswer =
    matchLines.length > 0
      ? t("page.team.slug.faq.upcoming.answerWithMatches", {
          matches: matchLines.join(", "),
          name,
        })
      : t("page.team.slug.faq.upcoming.answerNone", { name });

  return [
    {
      answer: rosterAnswer,
      question: t("page.team.slug.faq.roster.question", { name }),
    },
    {
      answer: t("page.team.slug.faq.rank.answerUnknown", { name }),
      question: t("page.team.slug.faq.rank.question", { name }),
    },
    {
      answer: upcomingAnswer,
      question: t("page.team.slug.faq.upcoming.question", { name }),
    },
  ];
});

const faqJsonLd = computed(() => buildFaqPage(faqItems.value));

setJsonLd("ld-json-team-faq", faqJsonLd);

const headingId = "team-faq-title";
</script>

<template>
  <section :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <h2 :id="headingId">
          {{ t("page.team.slug.faq.title") }}
        </h2>
      </template>
      <SAccordion
        :items="faqItems.map((item) => ({ content: item.answer, label: item.question }))"
      />
    </HubRail>
  </section>
</template>
