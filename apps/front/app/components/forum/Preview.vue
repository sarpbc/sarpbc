<script lang="ts" setup>
import { forumPostPath } from "@sarpbc/utils";

const user = useUser();

const {
  data: recentForumActivities,
  error,
  refresh,
} = await useLazyAsyncData(`forum-posts-preview`, () => getRecentForumActivities(), {
  getCachedData: getSharedCachedData,
});

const activities = computed(() => recentForumActivities.value ?? []);
</script>

<template>
  <HubRail caption="lead" :title="$t('components.forum.recentPosts')" :to="$localePath('/forum')">
    <HubCard>
      <SErrorState
        v-if="error"
        :message="$t('components.forum.recentPostsError')"
        @retry="refresh()"
      />
      <HubListItem
        v-for="activity in activities"
        :key="activity.id"
        size="compact"
        :to="$localePath(forumPostPath(activity.publicId, activity.slug))"
        :title="activity.title"
        class="text-xs font-normal text-default hover:text-highlighted"
      >
        <div class="min-w-0 flex-1 truncate">{{ activity.title }}</div>
        <div class="shrink-0 tabular-nums text-muted">{{ activity.replyCount }}</div>
      </HubListItem>
      <HubListItem
        v-if="user"
        size="compact"
        :to="$localePath('/forum/new')"
        class="text-xs font-normal text-muted hover:text-highlighted"
      >
        {{ $t("page.forum.index.createNewPost") }}
      </HubListItem>
    </HubCard>
  </HubRail>
</template>
