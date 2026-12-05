<script lang="ts" setup>
import { forumPostPath } from "@sarpbc/utils";

const route = useRoute();
const localePath = useLocalePath();
const { t, locale } = useI18n();
const { setPageSeo } = useSarpbcSeo();

const postRef = computed(() => String(route.params.ref));

const {
  data: post,
  pending,
  error,
  refresh,
} = await useAsyncData(
  () => `forum-post-${postRef.value}`,
  () => getPostById(postRef.value),
  {
    // WARNING: Nuxt's `pick` throws on a null result, which would turn a missing post into a 500.
    transform: (result) =>
      result && {
        author: result.author,
        content: result.content,
        createdAt: result.createdAt,
        id: result.id,
        publicId: result.publicId,
        slug: result.slug,
        title: result.title,
      },
    watch: [postRef],
  },
);

if (!post.value) {
  throwEntityLoadError(error.value, {
    failed: t("page.forum.post.failedToLoadPostData"),
    notFound: t("page.forum.post.postNotFound"),
  });
}

const { publicId, slug } = post.value;
const canonicalPath = localePath(forumPostPath(publicId, slug));

if (route.path !== canonicalPath) {
  await redirectToCanonical(route, canonicalPath);
}

const title = computed(() =>
  post.value?.title
    ? t("page.forum.post.seoTitleWithTitle", { title: post.value.title })
    : t("page.forum.post.seoTitleDefault"),
);

const description = computed(() =>
  post.value?.content
    ? t("page.forum.post.seoDescriptionWithTitle", {
        title: post.value.content.slice(0, 150),
      })
    : t("page.forum.post.seoDescriptionDefault"),
);

watch(
  [title, description],
  () => {
    setPageSeo({ description: description.value, title: title.value });
  },
  { immediate: true },
);
</script>

<template>
  <HubPageBody>
    <HubCard v-if="pending" aria-live="polite">
      <div class="flex h-row items-center justify-between gap-3 border-y border-separator px-3">
        <SSkeleton class="h-3 w-48" />
        <SSkeleton class="h-3 w-32" />
      </div>
      <div class="flex min-h-row items-center border-b border-separator px-3">
        <SSkeleton class="h-3 w-2/3" />
      </div>
    </HubCard>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.forum.post.failedToLoadPostData')" @retry="refresh()" />
    </HubCard>

    <template v-else-if="post">
      <HubCard class="h-row-grid">
        <div class="flex flex-col gap-1 border-y border-separator px-3 py-3">
          <h1 class="text-lg font-medium text-highlighted text-balance wrap-anywhere">
            {{ post.title }}
          </h1>
          <div class="flex min-w-0 items-center gap-3 text-xs text-muted">
            <span class="min-w-0 truncate">{{ post.author }}</span>
            <time :datetime="new Date(post.createdAt).toISOString()" class="shrink-0 tabular-nums">
              {{ longDateTimeFormatter(locale).format(new Date(post.createdAt)) }}
            </time>
          </div>
        </div>
        <div class="flex min-h-row items-center border-b border-separator px-3 py-2">
          <p class="min-w-0 whitespace-pre-wrap text-sm leading-6 text-default">
            {{ post.content }}
          </p>
        </div>
      </HubCard>

      <DiscussionCommentThread target-type="forumPost" :target-id="post.id" />
    </template>
  </HubPageBody>
</template>
