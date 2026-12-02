<script setup lang="ts">
import { localizedNewsFields, parseLocale } from "@sarpbc/utils";
import { NEWS_NOTE_LOCALES } from "@sarpbc/types";
import type { NewsNoteLocale } from "@sarpbc/types";
import { newsSurfaceClass } from "~/utils/news-editor-layout";

const title = defineModel<string>("title", { required: true });
const titleFr = defineModel<string>("titleFr", { required: true });
const content = defineModel<string>("content", { required: true });
const contentFr = defineModel<string>("contentFr", { required: true });

const { t } = useI18n();
const { reviewSlug = null } = defineProps<{ reviewSlug?: string | null }>();

const editorLocale = ref<NewsNoteLocale>("en");
const previewing = ref(false);

const localeTabs = computed(() => [
  { label: t("page.news.locale.en"), value: "en" },
  { label: t("page.news.locale.fr"), value: "fr" },
]);

const selectLocale = (value: string) => {
  const next = NEWS_NOTE_LOCALES.find((code) => code === value);

  if (next) {
    editorLocale.value = next;
  }
};

const review = reviewSlug === null ? null : useNewsNotes(reviewSlug);
const reviewing = ref(false);
const activeNoteId = ref<string | null>(null);
const selectedQuote = ref("");
const anchoredNoteIds = ref(new Set<string>());

const localeNotes = computed(() =>
  (review?.notes.value ?? []).filter((note) => note.locale === editorLocale.value),
);

const highlightedNotes = computed(() =>
  localeNotes.value.filter((note) => note.resolvedAt === null),
);

const openNoteCount = computed(() => highlightedNotes.value.length);

const addNote = async (body: string) => {
  const note = await review?.add({
    body,
    locale: editorLocale.value,
    quote: selectedQuote.value,
  });

  if (note) {
    activeNoteId.value = note.id;
  }

  return Boolean(note);
};

const notesPanel = useTemplateRef("notesPanel");

const startNote = async () => {
  reviewing.value = true;
  await nextTick();
  notesPanel.value?.focusComposer();
};

const selectNote = (id: string) => {
  activeNoteId.value = id;
  reviewing.value = true;
};

const editorContent = computed({
  get: () => (editorLocale.value === "en" ? content.value : contentFr.value),
  set: (value: string) => {
    if (editorLocale.value === "en") {
      content.value = value;
    } else {
      contentFr.value = value;
    }
  },
});

watch(editorLocale, () => {
  activeNoteId.value = null;
  selectedQuote.value = "";
});

const preview = computed(() =>
  localizedNewsFields(
    {
      content: content.value,
      contentFr: contentFr.value,
      title: title.value,
      titleFr: titleFr.value,
    },
    parseLocale(editorLocale.value),
  ),
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-2">
      <STabs
        :model-value="editorLocale"
        :items="localeTabs"
        :ariaLabel="$t('page.news.locale.tabs')"
        @update:model-value="selectLocale"
      />
      <div class="flex items-center gap-1">
        <STooltip v-if="review" :text="$t('page.news.notes.toggle')">
          <SButton
            icon="i-lucide-message-square-text"
            size="sm"
            :variant="reviewing ? 'secondary' : 'tertiary'"
            :aria-pressed="reviewing"
            :aria-label="$t('page.news.notes.toggleCount', { count: openNoteCount })"
            :label="openNoteCount > 0 ? String(openNoteCount) : null"
            @click="reviewing = !reviewing"
          />
        </STooltip>
        <STooltip
          :text="
            previewing ? $t('page.news.create.preview.hide') : $t('page.news.create.preview.show')
          "
        >
          <SButton
            :icon="previewing ? 'i-lucide-eye-off' : 'i-lucide-eye'"
            size="sm"
            :variant="previewing ? 'secondary' : 'tertiary'"
            :aria-pressed="previewing"
            :aria-label="
              previewing ? $t('page.news.create.preview.hide') : $t('page.news.create.preview.show')
            "
            @click="previewing = !previewing"
          />
        </STooltip>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
      <SScrollArea v-show="!previewing" class="min-h-0 flex-1">
        <div class="py-4">
          <NewsArticleEditor
            :key="editorLocale"
            v-model="editorContent"
            :notes="highlightedNotes"
            :active-note-id="activeNoteId"
            :commentable="review !== null"
            @comment="startNote"
            @select-note="selectNote"
            @selection-quote="selectedQuote = $event"
            @anchored-notes="anchoredNoteIds = $event"
          />
        </div>
      </SScrollArea>

      <SScrollArea v-show="previewing" class="min-h-0 flex-1">
        <div class="py-4">
          <div :class="[newsSurfaceClass, 'sm:px-4']">
            <NewsMarkdownPreview v-if="preview.content" :value="preview.content" />
            <p v-else class="text-muted italic">
              {{ $t("page.news.create.preview.empty") }}
            </p>
          </div>
        </div>
      </SScrollArea>

      <NewsReviewNotes
        v-if="review && reviewing"
        ref="notesPanel"
        v-model:active="activeNoteId"
        :notes="localeNotes"
        :anchored="anchoredNoteIds"
        :quote="previewing ? '' : selectedQuote"
        :pending="review.pending.value"
        :error="review.error.value"
        :add="addNote"
        @resolve="review.resolve"
        @remove="review.remove"
        @retry="review.refresh()"
        @close="reviewing = false"
      />
    </div>
  </div>
</template>
