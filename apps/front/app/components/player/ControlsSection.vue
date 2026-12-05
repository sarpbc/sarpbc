<script lang="ts" setup>
import { contentLocale } from "@sarpbc/utils";

const { slug } = defineProps<{ slug: string }>();

const { t, locale } = useI18n();

const localeCode = computed(() => contentLocale(locale.value));

const { data: doc } = await useAsyncData(
  () => `player-controls-${localeCode.value}-${slug}`,
  () =>
    queryCollection("playerControls").path(`/player-controls/${localeCode.value}/${slug}`).first(),
  { watch: [localeCode, () => slug] },
);

const hasContent = computed(() => (doc.value?.body.value.length ?? 0) > 0);
</script>

<template>
  <section v-if="doc && hasContent" aria-labelledby="controls">
    <HubRail>
      <template #caption>
        <h2 id="controls">{{ t("page.player.slug.controls") }}</h2>
      </template>
      <ContentRenderer
        :value="doc"
        :lang="localeCode"
        class="sb-prose border-x border-b border-separator p-4 text-sm text-muted [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:font-medium [&_h3]:text-highlighted [&_p]:mb-3 [&_strong]:font-medium [&_strong]:text-highlighted"
      />
    </HubRail>
  </section>
</template>
