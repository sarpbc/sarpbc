<script setup lang="ts">
import { mergeAttributes } from "@tiptap/core";
import { Code } from "@tiptap/extension-code";
import { DragHandle } from "@tiptap/extension-drag-handle-vue-3";
import { HorizontalRule } from "@tiptap/extension-horizontal-rule";
import { Image } from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import type { MatchBlockSelector } from "@sarpbc/types";
import type { NewsEntityTagKind } from "@sarpbc/utils";
import { DEFAULT_EDITOR_HANDLERS } from "~/utils/editor/handlers";
import { newsEditorExtensions } from "~/utils/editor/nodes";
import { createSlashCommands } from "~/utils/editor/slash-commands";
import SlashMenu from "~/components/news/SlashMenu.vue";
import {
  ReviewNotes,
  anchoredNoteIds,
  selectionQuote,
  showReviewNotes,
} from "~/utils/editor/review-notes";
import type { EditorHandlers, HeadingLevel } from "~/utils/editor/handlers";
import type { SlashItem } from "~/utils/editor/slash-commands";
import type { ReviewNoteAnchor } from "~/utils/editor/review-notes";
import type { ChainedCommands, Content, Editor } from "@tiptap/core";

const content = defineModel<string>({ required: true });

const {
  notes = [],
  activeNoteId = null,
  commentable = false,
} = defineProps<{
  notes?: ReviewNoteAnchor[];
  activeNoteId?: string | null;
  commentable?: boolean;
}>();

const emit = defineEmits<{
  selectNote: [id: string];
  selectionQuote: [quote: string];
  anchoredNotes: [ids: Set<string>];
  comment: [];
}>();

const { t } = useI18n();

const entityPickerOpen = ref(false);
const entityKind = ref<NewsEntityTagKind>("player");
const tweetPickerOpen = ref(false);
const matchPickerOpen = ref(false);
const matchPickerBlock = ref<MatchBlockSelector | null>(null);
let pickerEditor: Editor | null = null;
let applyBlock: ((block: MatchBlockSelector) => void) | null = null;

const insertFromPicker = (open: Ref<boolean>, inserted: Content) => {
  try {
    pickerEditor?.chain().focus().insertContent(inserted).run();
  } finally {
    open.value = false;
    pickerEditor = null;
  }
};

const insertEntityTag = ({ slug, label }: { slug: string; label: string }) => {
  insertFromPicker(entityPickerOpen, [
    { attrs: { label, slug }, type: `${entityKind.value}Tag` },
    { text: " ", type: "text" },
  ]);
};

const insertTweetTag = (url: string) => {
  insertFromPicker(tweetPickerOpen, [{ attrs: { url }, type: "tweetTag" }, { type: "paragraph" }]);
};

const openMatchBlockPicker = (
  block: MatchBlockSelector | null,
  onApply: (block: MatchBlockSelector) => void,
) => {
  matchPickerBlock.value = block;
  applyBlock = onApply;
  matchPickerOpen.value = true;
};

provideEditMatchBlock(openMatchBlockPicker);

const applyMatchBlock = (block: MatchBlockSelector) => {
  try {
    applyBlock?.(block);
  } finally {
    matchPickerOpen.value = false;
    applyBlock = null;
  }
};

const pickerHandler = (open: (editor: Editor) => void) => ({
  canExecute: () => true,
  execute: (editor: Editor) => {
    open(editor);

    return editor.chain();
  },
  isActive: () => false,
});

const openEntityPicker = (kind: NewsEntityTagKind) =>
  pickerHandler((editor) => {
    entityKind.value = kind;
    pickerEditor = editor;
    entityPickerOpen.value = true;
  });

const DEFAULT_TABLE = { cols: 3, rows: 3, withHeaderRow: true } as const;

const handlers: EditorHandlers = {
  ...DEFAULT_EDITOR_HANDLERS,
  matchBlock: pickerHandler((editor) => {
    openMatchBlockPicker(null, (block) => {
      editor
        .chain()
        .focus()
        .insertContent([
          { attrs: matchBlockNodeAttrs(block), type: "matchBlock" },
          { type: "paragraph" },
        ])
        .run();
    });
  }),
  playerTag: openEntityPicker("player"),
  table: {
    canExecute: (editor) => editor.can().insertTable(DEFAULT_TABLE),
    execute: (editor) => editor.chain().focus().insertTable(DEFAULT_TABLE),
    isActive: (editor) => editor.isActive("table"),
  },
  teamTag: openEntityPicker("team"),
  tweetTag: pickerHandler((editor) => {
    pickerEditor = editor;
    tweetPickerOpen.value = true;
  }),
};

const HEADING_LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4];

const MARKS = [
  ["bold", "i-lucide-bold"],
  ["italic", "i-lucide-italic"],
  ["underline", "i-lucide-underline"],
  ["strike", "i-lucide-strikethrough"],
  ["code", "i-lucide-code"],
] as const;

const toolbarItems = computed(() => [
  HEADING_LEVELS.map((level) => ({
    command: { kind: "heading", level },
    icon: `i-lucide-heading-${level}`,
    label: t("page.news.editor.heading", { level }),
  })),
  MARKS.map(([mark, icon]) => ({
    command: { kind: "mark", mark },
    icon,
    label: t(`page.news.editor.${mark}`),
  })),
  ...(commentable
    ? [
        [
          {
            icon: "i-lucide-message-square-plus",
            label: t("page.news.notes.comment"),
            onClick: () => emit("comment"),
          },
        ],
      ]
    : []),
]);

const tableToolbarItems = (editor: Editor) => {
  const item = (
    icon: string,
    label: string,
    command: (chain: ChainedCommands) => ChainedCommands,
  ) => ({
    icon,
    label: t(label),
    onClick: () => {
      command(editor.chain().focus()).run();
    },
  });

  return [
    [
      item("i-lucide-arrow-up-to-line", "page.news.editor.tableAddRowBefore", (chain) =>
        chain.addRowBefore(),
      ),
      item("i-lucide-arrow-down-to-line", "page.news.editor.tableAddRowAfter", (chain) =>
        chain.addRowAfter(),
      ),
      item("i-lucide-trash-2", "page.news.editor.tableDeleteRow", (chain) => chain.deleteRow()),
    ],
    [
      item("i-lucide-arrow-left-to-line", "page.news.editor.tableAddColumnBefore", (chain) =>
        chain.addColumnBefore(),
      ),
      item("i-lucide-arrow-right-to-line", "page.news.editor.tableAddColumnAfter", (chain) =>
        chain.addColumnAfter(),
      ),
      item("i-lucide-trash-2", "page.news.editor.tableDeleteColumn", (chain) =>
        chain.deleteColumn(),
      ),
    ],
    [
      {
        ...item("i-lucide-table-2", "page.news.editor.tableDeleteTable", (chain) =>
          chain.deleteTable(),
        ),
        danger: true,
      },
    ],
  ];
};

const shouldShowTableToolbar = ({
  editor: current,
  view,
}: {
  editor: Editor;
  view: { hasFocus: () => boolean };
}) => current.isActive("table") && view.hasFocus();

const slashGroups = () => [
  {
    items: [
      { icon: "i-lucide-type", kind: "paragraph", label: t("page.news.editor.paragraph") },
      ...HEADING_LEVELS.slice(0, 3).map((level) => ({
        icon: `i-lucide-heading-${level}`,
        kind: "heading",
        label: t("page.news.editor.heading", { level }),
        level,
      })),
    ],
    label: t("page.news.editor.text"),
  },
  {
    items: [
      { icon: "i-lucide-list", kind: "bulletList", label: t("page.news.editor.bulletList") },
      {
        icon: "i-lucide-list-ordered",
        kind: "orderedList",
        label: t("page.news.editor.orderedList"),
      },
    ],
    label: t("page.news.editor.lists"),
  },
  {
    items: [
      { icon: "i-lucide-text-quote", kind: "blockquote", label: t("page.news.editor.blockquote") },
      { icon: "i-lucide-square-code", kind: "codeBlock", label: t("page.news.editor.codeBlock") },
      {
        icon: "i-lucide-separator-horizontal",
        kind: "horizontalRule",
        label: t("page.news.editor.divider"),
      },
      {
        icon: "i-fluent-person-24-regular",
        kind: "playerTag",
        label: t("page.news.editor.insertPlayer"),
      },
      {
        icon: "i-fluent-people-team-24-regular",
        kind: "teamTag",
        label: t("page.news.editor.insertTeam"),
      },
      { icon: "i-ri-twitter-x-fill", kind: "tweetTag", label: t("page.news.editor.insertTweet") },
      {
        icon: "i-fluent-trophy-24-regular",
        kind: "matchBlock",
        label: t("page.news.editor.insertMatches"),
      },
      { icon: "i-lucide-table", kind: "table", label: t("page.news.editor.insertTable") },
    ],
    label: t("page.news.editor.insert"),
  },
];

const runSlashItem = (editor: Editor, item: SlashItem) => {
  handlers[item.kind]?.execute(editor, item).run();
};

const editor = useEditor({
  content: content.value,
  contentType: "markdown",
  editorProps: {
    attributes: {
      autocapitalize: "off",
      autocomplete: "off",
      autocorrect: "off",
      class: "article-editor__base",
    },
  },
  extensions: [
    Markdown.configure({ markedOptions: { gfm: true } }),
    StarterKit.configure({
      code: false,
      dropcursor: { color: "var(--sb-primary)", width: 2 },
      horizontalRule: false,
      link: { openOnClick: false },
    }),
    Code.extend({ excludes: "code" }),
    HorizontalRule.extend({
      renderHTML() {
        return [
          "div",
          mergeAttributes(this.options.HTMLAttributes, { "data-type": this.name }),
          ["hr"],
        ];
      },
    }),
    Image,
    Placeholder.configure({
      placeholder: t("page.news.create.placeholder"),
      showOnlyCurrent: true,
      showOnlyWhenEditable: false,
    }),
    createSlashCommands({ groups: slashGroups, menu: SlashMenu, run: runSlashItem }),
    ...newsEditorExtensions,
    ReviewNotes.configure({ onSelect: (id) => emit("selectNote", id) }),
  ],
  onSelectionUpdate: ({ editor: current }) => {
    emit("selectionQuote", selectionQuote(current.state));
  },
  onUpdate: ({ editor: current, transaction }) => {
    if (transaction.docChanged) {
      content.value = current.getMarkdown();
      emit("anchoredNotes", anchoredNoteIds(current.state));
    }
  },
});

watch([editor, () => notes, () => activeNoteId], ([current]) => {
  if (!current) {
    return;
  }

  current.view.dispatch(showReviewNotes(current.state, { activeId: activeNoteId, notes }));
  emit("anchoredNotes", anchoredNoteIds(current.state));
});

watch(
  () => activeNoteId,
  (id) => {
    if (id !== null) {
      editor.value?.view.dom
        .querySelector(`[data-review-note="${id}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  },
  { flush: "post" },
);

const handleHeight = ref("1.75rem");

const firstLineHeight = (element: HTMLElement) => {
  const line = element.querySelector<HTMLElement>("p, h1, h2, h3, h4, h5, h6") ?? element;
  const style = getComputedStyle(line);
  const height = Number(style.lineHeight.replace("px", ""));

  return Number.isNaN(height) ? Number(style.fontSize.replace("px", "")) * 1.2 : height;
};

const alignHandle = ({ pos }: { pos: number }) => {
  const element = editor.value?.view.nodeDOM(pos);

  if (element instanceof HTMLElement) {
    handleHeight.value = `${firstLineHeight(element)}px`;
  }
};

watch(content, (value) => {
  const current = editor.value;

  if (!current || current.getMarkdown() === value) {
    return;
  }

  current.commands.setContent(value, { contentType: "markdown" });
});

onBeforeUnmount(() => {
  editor.value?.destroy();
});
</script>

<template>
  <div class="article-editor mx-auto h-full w-full max-w-news flex-1">
    <template v-if="editor">
      <NewsEditorToolbar :editor="editor" :handlers="handlers" :items="toolbarItems" />
      <NewsEditorToolbar
        :editor="editor"
        :handlers="handlers"
        :items="tableToolbarItems(editor)"
        :should-show="shouldShowTableToolbar"
      />
      <DragHandle
        :editor="editor"
        class="article-editor__handle"
        :style="{ height: handleHeight }"
        :on-node-change="alignHandle"
      >
        <Icon name="i-fluent-re-order-dots-vertical-24-regular" class="size-4" />
      </DragHandle>
      <EditorContent :editor="editor" class="relative size-full flex-1" />
    </template>
  </div>

  <NewsEntityTagPicker
    v-model:open="entityPickerOpen"
    :kind="entityKind"
    @select="insertEntityTag"
  />
  <NewsTweetTagPicker v-model:open="tweetPickerOpen" @select="insertTweetTag" />
  <NewsMatchBlockPicker
    v-model:open="matchPickerOpen"
    :block="matchPickerBlock"
    @select="applyMatchBlock"
  />
</template>

<style scoped>
.article-editor :deep(.article-editor__base) {
  width: 100%;
  outline: none;
}

@media (width >= 40rem) {
  .article-editor :deep(.article-editor__base) {
    padding-inline: 1rem;
  }
}

.article-editor :deep(.article-editor__base > *) {
  margin-block: 1.25rem;
}

.article-editor :deep(.article-editor__base > :first-child) {
  margin-top: 0;
}

.article-editor :deep(.article-editor__base > :last-child) {
  margin-bottom: 0;
}

.article-editor :deep(::selection) {
  background: color-mix(in oklab, var(--sb-primary) 20%, transparent);
}

.article-editor :deep(p) {
  line-height: 1.75rem;
}

.article-editor :deep(a) {
  color: var(--sb-primary);
  font-weight: 500;
}

.article-editor :deep(:is(h1, h2, h3, h4, h5, h6)) {
  color: var(--sb-text-highlighted);
  font-weight: 500;
}

.article-editor :deep(h1) {
  font-size: 1.875rem;
}

.article-editor :deep(h2) {
  font-size: 1.5rem;
}

.article-editor :deep(h3) {
  font-size: 1.25rem;
}

.article-editor :deep(h4) {
  font-size: 1.125rem;
}

.article-editor :deep(blockquote) {
  padding-inline-start: 1rem;
  border-inline-start: 4px solid var(--sb-border-accented);
  font-style: italic;
}

.article-editor :deep([data-type="horizontalRule"]) {
  margin-block: 2rem;
  padding-block: 0.5rem;
}

.article-editor :deep(hr) {
  border: 0;
  border-top: 1px solid var(--sb-border);
}

.article-editor :deep(pre) {
  overflow-x: auto;
  padding: 0.75rem 1rem;
  background: var(--sb-bg-muted);
  border-radius: var(--sb-radius-surface);
  font-size: 0.875rem;
  line-height: 1.5rem;
  white-space: pre-wrap;
}

.article-editor :deep(code) {
  display: inline-block;
  padding: 0.125rem 0.375rem;
  border-radius: calc(var(--sb-radius-control) / 2);
  background: var(--sb-bg-muted);
  color: var(--sb-text-highlighted);
  font-family: ui-monospace, monospace;
  font-size: 0.875rem;
  font-weight: 500;
}

.article-editor :deep(pre code) {
  display: inline;
  padding: 0;
  background: none;
  color: inherit;
}

.article-editor :deep(:is(ul, ol)) {
  padding-inline-start: 1.5rem;
}

.article-editor :deep(ul) {
  list-style: disc;
}

.article-editor :deep(ol) {
  list-style: decimal;
}

.article-editor :deep(li) {
  margin-block: 0.375rem;
  padding-inline-start: 0.375rem;
}

.article-editor :deep(img) {
  display: block;
  max-width: 100%;
  border-radius: var(--sb-radius-surface);
}

.article-editor :deep(img.ProseMirror-selectednode) {
  outline: 2px solid var(--sb-primary);
}

.article-editor :deep(.ProseMirror-selectednode:not(img):not(pre):not([data-node-view-wrapper])) {
  background: color-mix(in oklab, var(--sb-primary) 20%, transparent);
}

.article-editor :deep(:is(p, h1, h2, h3, h4, h5, h6).is-empty::before) {
  float: inline-start;
  height: 0;
  color: var(--sb-text-dimmed);
  content: attr(data-placeholder);
  pointer-events: none;
}

.article-editor :deep(.review-note) {
  background: color-mix(in oklab, var(--sb-warning) 18%, transparent);
  border-bottom: 2px solid color-mix(in oklab, var(--sb-warning) 60%, transparent);
  cursor: pointer;
}

.article-editor :deep(.review-note--active) {
  background: color-mix(in oklab, var(--sb-warning) 36%, transparent);
  border-bottom-color: var(--sb-warning);
}

.article-editor__handle {
  display: flex;
  align-items: center;
  color: var(--sb-text-dimmed);
  cursor: grab;
}
</style>
