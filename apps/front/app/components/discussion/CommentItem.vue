<script lang="ts" setup>
import type { Reply, ReplyTargetType } from "@sarpbc/types";
import { canModerateComments } from "@sarpbc/utils";
import { commentAnchorId } from "~/utils/comment-permalink";

const { comment, targetType, targetId } = defineProps<{
  comment: Reply;
  targetType: ReplyTargetType;
  targetId: string;
}>();

const emit = defineEmits<{
  changed: [];
}>();

const { t, locale } = useI18n();
const user = useUser();
const toast = useToast();
const displayReply = ref(false);
const displayReport = ref(false);
const menuOpen = ref(false);
const isModerating = ref(false);
const canModerate = computed(() => canModerateComments(user.value));
const canReport = computed(() => !!user.value && user.value.id !== comment.author.id);

const permalink = inject<{
  highlightedCommentId: Ref<string | null>;
  navigateToComment: (commentId: string) => void;
}>("commentPermalink");

const authorLabel = computed(() => comment.author.userName);
const anchorId = computed(() => commentAnchorId(comment.id));
const isHighlighted = computed(() => permalink?.highlightedCommentId.value === comment.id);
const menuId = computed(() => `comment-menu-${comment.id}`);
const replies = computed(() => comment.replies ?? []);
const hasReplies = computed(() => replies.value.length > 0);

const onCommentCreated = () => {
  displayReply.value = false;
  emit("changed");
};

const onPermalinkClick = () => {
  menuOpen.value = false;
  permalink?.navigateToComment(comment.id);
};

const onReportClick = () => {
  menuOpen.value = false;
  displayReport.value = true;
};

const onHide = async () => {
  menuOpen.value = false;
  isModerating.value = true;
  const ok = await hideComment(comment.id);
  isModerating.value = false;

  if (ok) {
    toast.add({ color: "success", title: t("components.discussion.messages.hidden") });
    emit("changed");

    return;
  }

  toast.add({
    color: "danger",
    description: t("components.discussion.messages.moderateError"),
    title: t("components.discussion.messages.errorTitle"),
  });
};

const onDelete = async () => {
  menuOpen.value = false;
  isModerating.value = true;
  const ok = await deleteComment(comment.id);
  isModerating.value = false;

  if (ok) {
    toast.add({ color: "success", title: t("components.discussion.messages.deleted") });
    emit("changed");

    return;
  }

  toast.add({
    color: "danger",
    description: t("components.discussion.messages.moderateError"),
    title: t("components.discussion.messages.errorTitle"),
  });
};
</script>

<template>
  <article
    :id="anchorId"
    class="w-full flex flex-col scroll-mt-24 outline-none"
    :aria-label="authorLabel"
  >
    <HubPanel as="div" :class="{ 'comment-highlight': isHighlighted }">
      <template #title>
        <DiscussionAvatar :name="authorLabel" />
        <span class="truncate text-sm font-medium text-highlighted" translate="no">
          {{ authorLabel }}
        </span>
        <time
          :datetime="comment.createdAt"
          :title="longDateTimeFormatter(locale).format(new Date(comment.createdAt))"
          class="shrink-0 text-xs text-muted tabular-nums"
        >
          {{ shortDateTimeFormatter(locale).format(new Date(comment.createdAt)) }}
        </time>
      </template>

      <template #actions>
        <ForumSignInPrompt action="reply">
          <SButton
            variant="tertiary"
            size="sm"
            icon="i-fluent-arrow-reply-24-regular"
            class="text-muted"
            sound="press"
            :label="$t('components.discussion.reply')"
            @click="displayReply = !displayReply"
          />
        </ForumSignInPrompt>

        <SPopover v-model:open="menuOpen">
          <SButton
            variant="tertiary"
            size="sm"
            icon="i-fluent-more-horizontal-24-regular"
            class="justify-center pointer-coarse:size-10"
            sound="press"
            :aria-label="$t('components.discussion.moreActions')"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            :aria-controls="menuId"
          />
          <template #content>
            <div
              :id="menuId"
              role="menu"
              class="flex min-w-40 flex-col p-1"
              :aria-label="$t('components.discussion.moreActions')"
            >
              <SButton
                variant="tertiary"
                size="sm"
                icon="i-fluent-link-24-regular"
                class="justify-start"
                sound="press"
                role="menuitem"
                :label="$t('components.discussion.permalink')"
                @click="onPermalinkClick"
              />
              <SButton
                v-if="canReport"
                variant="tertiary"
                size="sm"
                icon="i-fluent-flag-24-regular"
                class="justify-start"
                sound="press"
                role="menuitem"
                :label="$t('components.discussion.report.action')"
                @click="onReportClick"
              />
              <SButton
                v-if="canModerate"
                variant="tertiary"
                size="sm"
                icon="i-fluent-eye-off-24-regular"
                class="justify-start"
                sound="press"
                role="menuitem"
                :label="$t('components.discussion.hide')"
                :loading="isModerating"
                :disabled="isModerating"
                @click="onHide"
              />
              <SButton
                v-if="canModerate"
                variant="tertiary"
                danger
                size="sm"
                icon="i-fluent-delete-24-regular"
                class="justify-start"
                sound="press"
                role="menuitem"
                :label="$t('components.discussion.delete')"
                :loading="isModerating"
                :disabled="isModerating"
                @click="onDelete"
              />
            </div>
          </template>
        </SPopover>
      </template>

      <div class="whitespace-pre-wrap px-3 py-3 text-sm leading-relaxed text-default text-pretty">
        {{ comment.content }}
      </div>
    </HubPanel>

    <DiscussionCommentReportModal v-model:open="displayReport" :comment-id="comment.id" />

    <div v-if="displayReply || hasReplies" class="flex w-full flex-col gap-4 pt-4 pl-6">
      <DiscussionCommentComposer
        v-if="displayReply && user"
        :target-type="targetType"
        :target-id="targetId"
        :reply-to-id="comment.id"
        :placeholder="$t('components.discussion.replyPlaceholder', { name: authorLabel })"
        autofocus
        @comment-created="onCommentCreated"
      />

      <DiscussionCommentItem
        v-for="child in replies"
        :key="child.id"
        :comment="child"
        :target-type="targetType"
        :target-id="targetId"
        @changed="emit('changed')"
      />
    </div>
  </article>
</template>

<style scoped>
.comment-highlight {
  animation: comment-highlight var(--duration-emphasis) ease-out;
}

@keyframes comment-highlight {
  0%,
  15% {
    background-color: color-mix(in srgb, var(--ui-color-primary-500) 18%, transparent);
  }

  100% {
    background-color: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .comment-highlight {
    animation: none;
    background-color: color-mix(in srgb, var(--ui-color-primary-500) 12%, transparent);
  }
}
</style>
