import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

export interface ReviewNoteAnchor {
  id: string;
  quote: string;
}

interface ReviewNotesView {
  notes: ReviewNoteAnchor[];
  activeId: string | null;
}

interface ReviewNoteRange {
  id: string;
  from: number;
  to: number;
}

interface ReviewNotesState {
  ranges: ReviewNoteRange[];
  decorations: DecorationSet;
}

const reviewNotesKey = new PluginKey<ReviewNotesState>("reviewNotes");
const views = new WeakMap<Plugin, ReviewNotesView>();

const indexText = (doc: ProseMirrorNode) => {
  let text = "";
  const positions: number[] = [];

  doc.descendants((node, pos) => {
    if (node.isTextblock && text.length > 0) {
      text += "\n";
      positions.push(pos);
    }

    if (node.isText && node.text !== undefined) {
      text += node.text;

      for (let offset = 0; offset < node.text.length; offset += 1) {
        positions.push(pos + offset);
      }
    }
  });

  return { positions, text };
};

const NO_NOTES: ReviewNotesView = { activeId: null, notes: [] };

const highlight = (doc: ProseMirrorNode, { notes, activeId }: ReviewNotesView = NO_NOTES) => {
  const { positions, text } = indexText(doc);

  const ranges = notes.flatMap((note) => {
    const start = note.quote.length === 0 ? -1 : text.indexOf(note.quote);
    const from = positions[start];
    const last = positions[start + note.quote.length - 1];

    return from === undefined || last === undefined ? [] : [{ from, id: note.id, to: last + 1 }];
  });

  const decorations = DecorationSet.create(
    doc,
    ranges.map(({ id, from, to }) =>
      Decoration.inline(from, to, {
        class: id === activeId ? "review-note review-note--active" : "review-note",
        "data-review-note": id,
      }),
    ),
  );

  return { decorations, ranges } satisfies ReviewNotesState;
};

/**
 * Plain text of the current selection, in the form review notes anchor on.
 */
export const selectionQuote = (state: EditorState) => {
  const { from, to } = state.selection;
  const { positions, text } = indexText(state.doc);

  const start = positions.findIndex((position) => position >= from);
  const end = positions.findIndex((position) => position >= to);

  return start === -1 ? "" : text.slice(start, end === -1 ? text.length : end).trim();
};

/**
 * Ids of the notes whose quoted passage is still in the document.
 */
export const anchoredNoteIds = (state: EditorState) =>
  new Set(reviewNotesKey.getState(state)?.ranges.map(({ id }) => id));

/**
 * Highlights the passages review notes quote, and reports a click on one.
 */
export const ReviewNotes = Extension.create<{ onSelect: (id: string) => void }>({
  addProseMirrorPlugins() {
    const { onSelect } = this.options;

    const plugin: Plugin<ReviewNotesState> = new Plugin<ReviewNotesState>({
      key: reviewNotesKey,
      props: {
        decorations: (state) => reviewNotesKey.getState(state)?.decorations,
        handleClick: (view, pos) => {
          const range = reviewNotesKey
            .getState(view.state)
            ?.ranges.find(({ from, to }) => from <= pos && pos <= to);

          if (range) {
            onSelect(range.id);
          }

          return false;
        },
      },
      state: {
        apply: (transaction, current) =>
          transaction.docChanged || transaction.getMeta(reviewNotesKey) === true
            ? highlight(transaction.doc, views.get(plugin))
            : current,
        init: (_, state) => highlight(state.doc, views.get(plugin)),
      },
    });

    return [plugin];
  },
  name: "reviewNotes",
});

/**
 * Replaces the highlighted notes and the active one.
 */
export const showReviewNotes = (state: EditorState, next: ReviewNotesView) => {
  const plugin = reviewNotesKey.get(state);

  if (plugin) {
    views.set(plugin, next);
  }

  return state.tr.setMeta(reviewNotesKey, true).setMeta("addToHistory", false);
};
