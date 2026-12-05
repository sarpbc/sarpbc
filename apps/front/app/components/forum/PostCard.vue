<script lang="ts" setup>
import { forumPostPath } from "@sarpbc/utils";
import type { ForumPostListItem } from "@sarpbc/types";

interface Props {
  post: ForumPostListItem;
}

const { post } = defineProps<Props>();
</script>

<template>
  <HubListItem
    size="default"
    :to="$localePath(forumPostPath(post.publicId, post.slug))"
    class="min-w-0 gap-3"
  >
    <h3 class="min-w-0 flex-1 truncate text-sm text-default group-hover:text-highlighted">
      {{ post.title }}
    </h3>
    <span class="hidden w-32 shrink-0 truncate text-xs text-muted sm:block">
      {{ post.author }}
    </span>
    <span
      class="w-16 shrink-0 text-end text-xs text-muted tabular-nums"
      :aria-label="
        $t(
          'page.forum.index.repliesAria',
          { count: post.commentCount },
          post.commentCount === 1 ? 1 : 2,
        )
      "
    >
      {{ post.commentCount }}
    </span>
    <span class="w-24 shrink-0 truncate text-end text-xs text-muted tabular-nums sm:w-28">
      {{ formatLocaleTimeAgo(new Date(post.createdAt)) }}
    </span>
  </HubListItem>
</template>
