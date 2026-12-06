<script lang="ts" setup>
import type { NewsType } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();
const slug = String(useRoute().params.slug);

const {
  data: article,
  error,
  refresh,
} = await useAsyncData(`admin-news-${slug}`, () => getNewsArticleAdmin(slug));

const items = computed(() => [
  { label: t("page.news.title"), to: localePath("/news") },
  { label: article.value?.title || article.value?.titleFr || slug },
]);

const title = ref("");
const titleFr = ref("");
const articleSlug = ref("");
const content = ref("");
const contentFr = ref("");
const seoTitle = ref("");
const seoDescription = ref("");
const seoTitleFr = ref("");
const seoDescriptionFr = ref("");
const imageUrl = ref<string | null>(null);
const articleType = ref<NewsType>("short");
const isDraft = ref(true);

watch(
  article,
  (loaded) => {
    if (!loaded) {
      return;
    }

    title.value = loaded.title;
    titleFr.value = loaded.titleFr ?? "";
    articleSlug.value = loaded.slug;
    content.value = loaded.content;
    contentFr.value = loaded.contentFr ?? "";
    seoTitle.value = loaded.seoTitle ?? "";
    seoDescription.value = loaded.seoDescription ?? "";
    seoTitleFr.value = loaded.seoTitleFr ?? "";
    seoDescriptionFr.value = loaded.seoDescriptionFr ?? "";
    imageUrl.value = loaded.imageUrl ?? null;
    articleType.value = loaded.type ?? "short";
    isDraft.value = loaded.isDraft;
  },
  { immediate: true },
);

const isSaving = ref(false);
const isPublishing = ref(false);
const isModalOpen = ref(false);

const saveArticle = async () => {
  isSaving.value = true;

  try {
    const updated = await editNewsArticle(slug, {
      content: content.value,
      contentFr: contentFr.value.trim() || null,
      imageUrl: imageUrl.value,
      seoDescription: seoDescription.value.trim() || null,
      seoDescriptionFr: seoDescriptionFr.value.trim() || null,
      seoTitle: seoTitle.value.trim() || null,
      seoTitleFr: seoTitleFr.value.trim() || null,
      slug: articleSlug.value.trim(),
      title: title.value,
      titleFr: titleFr.value.trim() || null,
      type: articleType.value,
    });

    isModalOpen.value = false;
    toast.add({ color: "success", title: t("page.news.edit.saved") });

    if (updated.slug !== slug) {
      await navigateTo(localePath(`/news/${updated.slug}`));
    }
  } catch (saveError) {
    reportError(saveError, t("page.news.edit.saveFailed"));
  } finally {
    isSaving.value = false;
  }
};

const togglePublish = async () => {
  if (isPublishing.value) {
    return;
  }

  if (isDraft.value && (title.value.trim() === "" || content.value.trim() === "")) {
    toast.add({ color: "danger", title: t("page.news.validation.englishRequiredToPublish") });

    return;
  }

  isPublishing.value = true;

  try {
    await (isDraft.value ? publishNewsArticle(slug) : unpublishNewsArticle(slug));

    isDraft.value = !isDraft.value;
    toast.add({
      color: "success",
      title: isDraft.value ? t("page.news.edit.unpublished") : t("page.news.edit.published"),
    });
  } catch (publishError) {
    reportError(publishError, t("page.news.edit.publishFailed"));
  } finally {
    isPublishing.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="items" />
    </template>
    <template #action>
      <SButton
        variant="secondary"
        :loading="isPublishing"
        :disabled="isPublishing || isSaving"
        @click="togglePublish"
      >
        {{ isDraft ? $t("page.news.edit.publish") : $t("page.news.edit.unpublish") }}
      </SButton>
      <NewsSaveModal
        v-model:open="isModalOpen"
        v-model:title="title"
        v-model:title-fr="titleFr"
        v-model:slug="articleSlug"
        v-model:type="articleType"
        v-model:image-url="imageUrl"
        :heading="$t('page.news.edit.save')"
        :saving="isSaving"
        slug-required
        @save="saveArticle"
      >
        <SFormField :label="$t('page.news.seo.titleEn')" :hint="$t('page.news.seo.titleHint')">
          <SInput v-model="seoTitle" class="w-full" autocomplete="off" />
        </SFormField>
        <SFormField
          :label="$t('page.news.seo.descriptionEn')"
          :hint="$t('page.news.seo.descriptionHint')"
        >
          <STextarea v-model="seoDescription" class="w-full" :rows="2" />
        </SFormField>
        <SFormField :label="$t('page.news.seo.titleFr')" :hint="$t('page.news.seo.titleHint')">
          <SInput v-model="seoTitleFr" class="w-full" autocomplete="off" />
        </SFormField>
        <SFormField
          :label="$t('page.news.seo.descriptionFr')"
          :hint="$t('page.news.seo.descriptionHint')"
        >
          <STextarea v-model="seoDescriptionFr" class="w-full" :rows="2" />
        </SFormField>
      </NewsSaveModal>
    </template>

    <SErrorState
      v-if="error"
      :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
      @retry="refresh()"
    />
    <NewsArticleForm
      v-else
      :review-slug="slug"
      v-model:title="title"
      v-model:title-fr="titleFr"
      v-model:content="content"
      v-model:content-fr="contentFr"
    />
  </NuxtLayout>
</template>
