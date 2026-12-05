<script lang="ts" setup>
import type { RouteLocationRaw } from "vue-router";

const { t } = useI18n();
const localePath = useLocalePath();

interface FooterLink {
  label: string;
  to: RouteLocationRaw;
}

interface FooterColumn {
  title: string;
  links: FooterLink[];
}

const columns = computed<FooterColumn[]>(() => [
  {
    links: [
      { label: t("general.news"), to: localePath("/") },
      { label: t("general.matches"), to: localePath("/matches") },
      { label: t("general.results"), to: localePath("/results") },
      { label: t("general.tournaments"), to: localePath("/tournaments") },
      { label: t("general.circuits"), to: localePath("/circuits") },
      { label: t("general.seasons"), to: localePath("/seasons") },
    ],
    title: t("components.footer.columns.competition"),
  },
  {
    links: [
      { label: t("general.teams"), to: localePath("/team") },
      { label: t("general.players"), to: localePath("/player") },
      { label: t("general.countries"), to: localePath("/countries") },
      { label: t("general.transfers"), to: localePath("/transfers") },
      { label: t("general.records"), to: localePath("/records") },
      { label: t("general.timeline"), to: localePath("/timeline") },
    ],
    title: t("components.footer.columns.explore"),
  },
  {
    links: [
      { label: t("page.game.airriddle.title"), to: localePath("/game/airriddle") },
      { label: t("page.game.pickems.title"), to: localePath("/game/pickems") },
      { label: t("page.game.career.title"), to: localePath("/game/career") },
      { label: t("general.forum"), to: localePath("/forum") },
      { label: t("general.streamers"), to: localePath("/streamers") },
    ],
    title: t("components.footer.columns.community"),
  },
  {
    links: [
      { label: t("components.footer.about"), to: localePath("/about") },
      { label: t("components.footer.brand"), to: localePath("/brand") },
      { label: t("components.footer.contact"), to: localePath("/contact") },
      {
        label: t("components.footer.contribute"),
        to: "https://github.com/sarpbc/sarpbc/blob/main/CONTRIBUTING.md",
      },
    ],
    title: t("components.footer.columns.project"),
  },
]);

const legalLinks = computed<FooterLink[]>(() => [
  { label: t("components.footer.cookiePolicy"), to: localePath("/cookie-policy") },
  { label: t("components.footer.legalNotice"), to: localePath("/legal-notice") },
  { label: t("components.footer.privacyPolicy"), to: localePath("/privacy-policy") },
  { label: t("components.footer.termsOfService"), to: localePath("/terms-of-service") },
]);

const socialLinks = computed(() => [
  {
    icon: "i-ri-twitter-x-line",
    label: t("components.footer.socialX"),
    to: "https://x.com/SARPBCorg",
  },
  {
    icon: "i-ri-github-line",
    label: t("components.footer.socialGitHub"),
    to: "https://github.com/sarpbc/sarpbc",
  },
]);

const year = new Date().getUTCFullYear();

const sourceLink = { external: true, rel: "noopener noreferrer", target: "_blank" } as const;
</script>

<template>
  <footer class="w-full border-t border-default">
    <div class="mx-auto max-w-7xl px-4 py-16 md:px-2 md:py-20 xl:px-0">
      <div class="grid gap-12 md:grid-cols-12">
        <div class="flex flex-col gap-6 md:col-span-4">
          <SLink
            :to="localePath('/')"
            class="flex w-fit items-center gap-3"
            :aria-label="$t('components.header.home')"
          >
            <img src="/sarpbc.svg" alt="" width="28" height="28" class="size-7" />
            <span class="text-base font-medium text-highlighted">sarpbc.org</span>
          </SLink>

          <i18n-t
            keypath="components.footer.disclaimer"
            tag="p"
            scope="global"
            class="max-w-sm text-sm leading-relaxed text-muted"
          >
            <template #pandascore>
              <SLink to="https://pandascore.co" variant="secondary" v-bind="sourceLink"
                >PandaScore</SLink
              >
            </template>
            <template #ballchasing>
              <SLink to="https://ballchasing.com" variant="secondary" v-bind="sourceLink"
                >Ballchasing</SLink
              >
            </template>
          </i18n-t>

          <ul class="flex items-center gap-4">
            <li v-for="social in socialLinks" :key="social.to">
              <SLink :to="social.to" :aria-label="social.label" v-bind="sourceLink">
                <Icon :name="social.icon" class="size-5" aria-hidden="true" />
              </SLink>
            </li>
          </ul>
        </div>

        <nav
          class="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 md:col-span-8"
          :aria-label="$t('components.footer.navLabel')"
        >
          <div v-for="column in columns" :key="column.title" class="flex flex-col gap-4">
            <h2 class="text-xs font-medium tracking-wide text-dimmed uppercase">
              {{ column.title }}
            </h2>
            <ul class="flex flex-col items-start gap-2.5">
              <li v-for="link in column.links" :key="link.label">
                <SLink :to="link.to" class="text-sm">
                  {{ link.label }}
                </SLink>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      <div
        class="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-default pt-6 text-xs"
      >
        <span class="text-dimmed">{{ $t("components.footer.copyright", { year }) }}</span>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <ul class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <li v-for="link in legalLinks" :key="link.label">
              <SLink :to="link.to">
                {{ link.label }}
              </SLink>
            </li>
          </ul>
          <div class="flex items-center gap-2">
            <SettingsLanguageToggle />
            <SettingsThemeSelect />
          </div>
        </div>
      </div>
    </div>
  </footer>
</template>
