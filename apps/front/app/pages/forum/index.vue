<script lang="ts" setup>
import { getPosts } from "~/composables/forum";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

setPageSeo({
  description: t("page.forum.index.description"),
  title: t("page.forum.index.title"),
});

const localePath = useLocalePath();
const user = useUser();

const {
  data: posts,
  pending,
  error,
  refresh,
} = await useLazyAsyncData("forum-posts", () => getPosts());
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.forum.index.pageTitle") }}</template>
      <template v-if="posts?.length" #meta>
        <span>{{ t("page.hub.headers.forumPosts", { count: posts.length }) }}</span>
      </template>
    </HubPageHeader>
    <div>
      <div v-if="user" class="flex h-row items-center justify-end">
        <SButton variant="primary" :to="localePath('/forum/new')">
          {{ t("page.forum.index.createNewPost") }}
        </SButton>
      </div>
      <HubCard v-if="pending && !posts?.length" aria-live="polite">
        <HubListItem v-for="index in 4" :key="index" size="default" class="gap-3">
          <SSkeleton class="h-3 w-48" />
          <SSkeleton class="ml-auto h-3 w-20" />
        </HubListItem>
      </HubCard>
      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.forum.index.error')" @retry="refresh()" />
      </HubCard>
      <HubCard v-else-if="posts?.length">
        <HubListItem size="compact" class="gap-3 text-xs text-muted" aria-hidden="true">
          <span class="min-w-0 flex-1">{{ t("page.forum.index.columns.topic") }}</span>
          <span class="hidden w-32 shrink-0 sm:block">{{
            t("page.forum.index.columns.author")
          }}</span>
          <span class="w-16 shrink-0 text-end">{{ t("page.forum.index.columns.replies") }}</span>
          <span class="w-24 shrink-0 text-end sm:w-28">{{
            t("page.forum.index.columns.date")
          }}</span>
        </HubListItem>
        <ForumPostCard v-for="post in posts" :key="post.id" :post="post" />
      </HubCard>
      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-chat-multiple-24-regular"
          :title="t('page.forum.index.noPosts')"
          :hint="t('page.forum.index.emptyHint')"
        />
      </HubCard>
    </div>
  </div>
</template>
