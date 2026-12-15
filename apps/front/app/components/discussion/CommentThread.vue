<script lang="ts" setup>
import type { PaginatedReplies, Reply, ReplyTargetType } from "@sarpbc/types";
import { parseCommentHash } from "~/utils/comment-permalink";
import { findCommentInTree } from "~/utils/comment-tree";

const {
  targetType,
  targetId,
  title = null,
  flushTop = false,
  prompts = [],
} = defineProps<{
  targetType: ReplyTargetType;
  targetId: string;
  title?: string | null;
  flushTop?: boolean;
  prompts?: readonly string[];
}>();

const { t } = useI18n();
const route = useRoute();
const user = useUser();

const { highlightedCommentId, navigateToComment, tryScrollFromHash } = useCommentPermalink();

provide("commentPermalink", {
  highlightedCommentId,
  navigateToComment,
});

const loadedExtraPages = ref(0);
const appendedReplies = ref<Reply[]>([]);
const loadingMore = ref(false);

const {
  data: pageData,
  pending,
  error,
  refresh,
} = await useAsyncData<PaginatedReplies>(
  () => `comments-${targetType}-${targetId}`,
  () => getCommentsByTarget(targetType, targetId, 0),
  {
    default: () => ({ limit: 25, page: 0, replies: [], total: 0 }),
    watch: [() => targetType, () => targetId],
  },
);

const comments = computed(() => [...(pageData.value?.replies ?? []), ...appendedReplies.value]);
const total = computed(() => pageData.value?.total ?? 0);
const pageSize = computed(() => pageData.value?.limit ?? 25);
const hasMore = computed(() => comments.value.length < total.value);

const isVisible = computed(
  () => pending.value || !!error.value || comments.value.length > 0 || !!user.value,
);

const resetExtraPages = () => {
  loadedExtraPages.value = 0;
  appendedReplies.value = [];
};

watch(
  () => [targetType, targetId] as const,
  () => {
    resetExtraPages();
  },
);

const loadMore = async () => {
  if (loadingMore.value || !hasMore.value) {
    return;
  }

  loadingMore.value = true;

  try {
    const nextPage = loadedExtraPages.value + 1;
    const result = await getCommentsByTarget(targetType, targetId, nextPage);
    appendedReplies.value = [...appendedReplies.value, ...result.replies];
    loadedExtraPages.value = nextPage;
  } finally {
    loadingMore.value = false;
  }
};

const onChanged = async () => {
  const pagesLoaded = loadedExtraPages.value + 1;
  const limit = refetchLimitForLoadedPages(pagesLoaded, pageSize.value);
  const result = await getCommentsByTarget(targetType, targetId, 0, limit);
  pageData.value = result;
  resetExtraPages();
};

const isCommentLoaded = (commentId: string) => findCommentInTree(comments.value, commentId);

const loadUntilCommentLoaded = async (commentId: string) => {
  if (isCommentLoaded(commentId)) {
    return true;
  }

  if (comments.value.length >= total.value) {
    return false;
  }

  await loadMore();

  return await loadUntilCommentLoaded(commentId);
};

const resolveHashTarget = async () => {
  const commentId = parseCommentHash(route.hash);

  if (!commentId) {
    return;
  }

  await loadUntilCommentLoaded(commentId);
  tryScrollFromHash();
};

watch(
  () => route.hash,
  () => {
    void nextTick(() => {
      void resolveHashTarget();
    });
  },
);

const prompt = ref<string | null>(null);

onMounted(() => {
  prompt.value = prompts[Math.floor(Math.random() * prompts.length)] ?? null;
  void nextTick(() => {
    void resolveHashTarget();
  });
});
</script>

<template>
  <HubRail v-if="isVisible" :title :caption="title ? 'section' : 'none'">
    <section class="w-full flex flex-col gap-4" :aria-label="t('components.discussion.heading')">
      <div
        v-if="pending"
        class="flex flex-col gap-4"
        :class="{ '-mt-px': flushTop }"
        aria-live="polite"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="h-24 border border-separator bg-elevated/40 animate-pulse"
        />
      </div>

      <HubCard v-else-if="error">
        <SErrorState :message="t('components.discussion.error')" @retry="refresh()" />
      </HubCard>

      <template v-else>
        <!-- Boxed comments overlap the caption hairline rather than stacking a second rule. -->
        <div v-if="comments.length" class="flex flex-col gap-4" :class="{ '-mt-px': flushTop }">
          <DiscussionCommentItem
            v-for="comment in comments"
            :key="comment.id"
            :comment="comment"
            :target-type="targetType"
            :target-id="targetId"
            @changed="onChanged"
          />

          <div v-if="hasMore" class="flex justify-center">
            <SButton
              variant="secondary"
              :loading="loadingMore"
              :disabled="loadingMore"
              @click="loadMore"
            >
              {{
                loadingMore
                  ? t("components.discussion.loadingMore")
                  : t("components.discussion.loadMore")
              }}
            </SButton>
          </div>
        </div>

        <HubCard v-if="user" class="min-h-row h-row-grid px-2 pb-3">
          <DiscussionCommentComposer
            :target-type="targetType"
            :target-id="targetId"
            :placeholder="prompt"
            @comment-created="onChanged"
          />
        </HubCard>
      </template>
    </section>
  </HubRail>
</template>
