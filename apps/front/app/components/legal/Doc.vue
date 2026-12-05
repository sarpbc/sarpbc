<script setup lang="ts">
import type { Collections } from "@nuxt/content";
import { contentLocale } from "@sarpbc/utils";

type LegalPage = Collections["legal"];

const { slug } = defineProps<{
  slug: string;
}>();

const { locale, t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const localeCode = computed(() => contentLocale(locale.value));

const { data: doc } = await useAsyncData<LegalPage | null>(
  () => `legal-${slug}-${localeCode.value}`,
  () => queryCollection("legal").path(`/legal/${localeCode.value}/${slug}`).first(),
  { watch: [localeCode] },
);

watch(
  doc,
  (value) => {
    if (!value) {
      return;
    }

    setPageSeo({
      description: value.description,
      title: t("components.legal.seoTitle", { title: value.title }),
    });
  },
  { immediate: true },
);
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col">
    <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
      <h1
        :lang="localeCode"
        class="text-3xl font-medium tracking-tight text-highlighted md:text-4xl"
      >
        {{ doc?.title }}
      </h1>
      <slot name="actions" />
    </div>

    <ContentRenderer
      v-if="doc"
      :value="doc"
      :lang="localeCode"
      class="sb-prose legal-prose text-muted [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-highlighted [&_h2]:mt-6 [&_h2]:mb-3 [&_h2]:first:mt-0 [&_h3]:font-medium [&_h3]:text-highlighted [&_h3]:mb-2 [&_h3]:mt-4 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:list-inside [&_ul]:space-y-1 [&_ul]:mb-3 [&_strong]:font-medium [&_strong]:text-highlighted [&_em]:not-italic [&_em]:block [&_em]:mb-6"
    />
    <p v-else class="text-muted">
      {{ $t("components.legal.notFound") }}
    </p>
  </div>
</template>
