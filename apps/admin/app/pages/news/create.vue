<script setup lang="ts">
import type { NewsType } from "@sarpbc/types";
import { toSlug } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const items = [
  { label: t("page.news.title"), to: localePath("/news") },
  { label: t("page.news.create.title") },
];

const title = ref("");
const titleFr = ref("");
const articleSlug = ref("");
const slugTouched = ref(false);
const content = ref("");
const contentFr = ref("");
const imageUrl = ref<string | null>(null);
const articleType = ref<NewsType>("short");
const isSaving = ref(false);
const isModalOpen = ref(false);

watch(
  () => title.value.trim() || titleFr.value.trim(),
  (next) => {
    if (!slugTouched.value) {
      articleSlug.value = toSlug(next);
    }
  },
);

const slugModel = computed({
  get: () => articleSlug.value,
  set: (value: string) => {
    slugTouched.value = true;
    articleSlug.value = value;
  },
});

const saveArticle = async () => {
  isSaving.value = true;

  try {
    const created = await createNewsArticle({
      content: content.value,
      contentFr: contentFr.value.trim() || null,
      imageUrl: imageUrl.value ?? undefined,
      slug: articleSlug.value.trim() || undefined,
      title: title.value,
      titleFr: titleFr.value.trim() || null,
      type: articleType.value,
    });

    isModalOpen.value = false;
    toast.add({ color: "success", title: t("page.news.create.saved") });
    await navigateTo(localePath(`/news/${created.slug}`));
  } catch (saveError) {
    reportError(saveError, t("page.news.create.saveFailed"));
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="items" />
    </template>
    <template #action>
      <NewsSaveModal
        v-model:open="isModalOpen"
        v-model:title="title"
        v-model:title-fr="titleFr"
        v-model:slug="slugModel"
        v-model:type="articleType"
        v-model:image-url="imageUrl"
        :heading="$t('page.news.create.title')"
        :saving="isSaving"
        @save="saveArticle"
      />
    </template>

    <NewsArticleForm
      v-model:title="title"
      v-model:title-fr="titleFr"
      v-model:content="content"
      v-model:content-fr="contentFr"
    />
  </NuxtLayout>
</template>
