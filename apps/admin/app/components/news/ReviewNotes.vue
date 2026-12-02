<script setup lang="ts">
import type { NewsNote } from "@sarpbc/types";
import { NEWS_NOTE_BODY_MAX_LENGTH, getApiErrorMessage } from "@sarpbc/utils";

const {
  notes,
  anchored,
  quote,
  pending,
  error = null,
  add,
} = defineProps<{
  notes: NewsNote[];
  anchored: Set<string>;
  quote: string;
  pending: boolean;
  error?: unknown;
  add: (body: string) => Promise<boolean>;
}>();

const active = defineModel<string | null>("active", { required: true });

const emit = defineEmits<{
  resolve: [id: string, resolved: boolean];
  remove: [id: string];
  retry: [];
  close: [];
}>();

const user = useUser();
const dateFormatter = useDateFormatter({ dateStyle: "medium", timeStyle: "short" });

const body = ref("");
const composer = useTemplateRef("composer");
const adding = ref(false);
const showResolved = ref(false);

const openNotes = computed(() => notes.filter((note) => note.resolvedAt === null));
const resolvedNotes = computed(() => notes.filter((note) => note.resolvedAt !== null));

const submit = async () => {
  const text = body.value.trim();

  if (!text || !quote || adding.value) {
    return;
  }

  adding.value = true;

  if (await add(text)) {
    body.value = "";
  }

  adding.value = false;
};

defineExpose({ focusComposer: () => composer.value?.focus() });

const isDetached = (note: NewsNote) => note.resolvedAt === null && !anchored.has(note.id);
</script>

<template>
  <aside
    class="flex min-h-0 w-full flex-col border-default bg-default sm:w-80 sm:border-l"
    :aria-label="$t('page.news.notes.title')"
  >
    <div class="flex items-center justify-between gap-2 border-b border-default px-4 py-2">
      <h2 class="text-sm font-semibold text-highlighted">{{ $t("page.news.notes.title") }}</h2>
      <SButton
        icon="i-lucide-x"
        size="sm"
        variant="tertiary"
        :aria-label="$t('page.news.notes.close')"
        @click="emit('close')"
      />
    </div>

    <div class="flex flex-col gap-2 border-b border-default p-4">
      <template v-if="quote">
        <blockquote class="line-clamp-3 border-s-2 border-accented ps-2 text-sm text-muted italic">
          {{ quote }}
        </blockquote>
        <STextarea
          ref="composer"
          v-model="body"
          :maxlength="NEWS_NOTE_BODY_MAX_LENGTH"
          :rows="2"
          autoresize
          class="w-full"
          :aria-label="$t('page.news.notes.body')"
          :placeholder="$t('page.news.notes.placeholder')"
          @keydown.meta.enter="submit"
          @keydown.ctrl.enter="submit"
        />
        <SButton
          size="sm"
          class="self-end"
          :label="$t('page.news.notes.add')"
          :loading="adding"
          :disabled="adding || !body.trim()"
          @click="submit"
        />
      </template>
      <p v-else class="text-sm text-muted">{{ $t("page.news.notes.selectHint") }}</p>
    </div>

    <SScrollArea class="min-h-0 flex-1">
      <SErrorState
        v-if="error"
        :message="getApiErrorMessage(error) ?? $t('page.news.notes.loadFailed')"
        @retry="emit('retry')"
      />
      <div v-else-if="pending && notes.length === 0" class="flex flex-col gap-3 p-4">
        <SSkeleton v-for="index in 3" :key="index" class="h-16 w-full" />
      </div>
      <SEmptyState
        v-else-if="notes.length === 0"
        icon="i-lucide-message-square-text"
        :title="$t('page.news.notes.empty')"
      />
      <template v-else>
        <p v-if="openNotes.length === 0" class="p-4 text-sm text-muted">
          {{ $t("page.news.notes.allResolved") }}
        </p>
        <ul class="flex flex-col">
          <li
            v-for="note in [...openNotes, ...(showResolved ? resolvedNotes : [])]"
            :key="note.id"
            class="flex flex-col gap-2 border-b border-default px-4 py-3"
            :class="note.id === active ? 'bg-elevated' : ''"
          >
            <SButton
              variant="tertiary"
              size="sm"
              class="h-auto justify-start p-0 text-start whitespace-normal"
              :disabled="!anchored.has(note.id)"
              :aria-label="$t('page.news.notes.showPassage')"
              @click="active = note.id"
            >
              <span class="line-clamp-2 text-sm text-muted italic">“{{ note.quote }}”</span>
            </SButton>
            <SBadge
              v-if="isDetached(note)"
              color="warning"
              class="self-start"
              :label="$t('page.news.notes.detached')"
            />
            <p class="text-sm whitespace-pre-line text-default">{{ note.body }}</p>
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs text-dimmed">
                {{ note.author.userName }} · {{ dateFormatter.format(new Date(note.createdAt)) }}
              </p>
              <div class="flex items-center gap-1">
                <STooltip
                  :text="
                    note.resolvedAt ? $t('page.news.notes.reopen') : $t('page.news.notes.resolve')
                  "
                >
                  <SButton
                    size="sm"
                    variant="tertiary"
                    :icon="note.resolvedAt ? 'i-lucide-rotate-ccw' : 'i-lucide-check'"
                    :aria-label="
                      note.resolvedAt ? $t('page.news.notes.reopen') : $t('page.news.notes.resolve')
                    "
                    @click="emit('resolve', note.id, note.resolvedAt === null)"
                  />
                </STooltip>
                <STooltip v-if="note.author.id === user?.id" :text="$t('page.news.notes.delete')">
                  <SButton
                    size="sm"
                    variant="tertiary"
                    icon="i-lucide-trash-2"
                    :aria-label="$t('page.news.notes.delete')"
                    @click="emit('remove', note.id)"
                  />
                </STooltip>
              </div>
            </div>
          </li>
        </ul>
        <SButton
          v-if="resolvedNotes.length > 0"
          variant="tertiary"
          size="sm"
          class="m-2"
          :label="
            showResolved
              ? $t('page.news.notes.hideResolved')
              : $t('page.news.notes.showResolved', { count: resolvedNotes.length })
          "
          @click="showResolved = !showResolved"
        />
      </template>
    </SScrollArea>
  </aside>
</template>
