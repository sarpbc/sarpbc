<script lang="ts" setup>
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

setPageSeo({
  description: t("page.game.index.description"),
  title: t("page.game.index.seoTitle"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.game.index.title") }}</template>
    </HubPageHeader>
    <HubCard>
      <ul>
        <li v-for="game in GAMES" :key="game.to">
          <GameListItem :game />
        </li>
      </ul>
    </HubCard>
  </div>
</template>
