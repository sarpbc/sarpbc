import { Node, mergeAttributes } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import { VueNodeViewRenderer } from "@tiptap/vue-3";
import type { JSONContent } from "@tiptap/core";
import type { NodeViewProps } from "@tiptap/vue-3";
import type { Component } from "vue";
import {
  newsEntityTagStart,
  newsMatchBlockFromAttrs,
  newsMatchTagStart,
  newsTweetTagStart,
  parseNewsEntityTag,
  parseNewsMatchTag,
  parseNewsTweetTag,
  serializeNewsEntityTag,
  serializeNewsMatchTag,
  serializeNewsTweetTag,
} from "@sarpbc/utils";
import type { NewsEntityTagKind } from "@sarpbc/utils";
import EntityTagNodeView from "~/components/news/EntityTagNodeView.vue";
import MatchBlockNodeView from "~/components/news/MatchBlockNodeView.vue";
import TweetTagNodeView from "~/components/news/TweetTagNodeView.vue";
import { EMPTY_MATCH_BLOCK_ATTRS, matchBlockNodeAttrs } from "~/composables/use-match-block-editor";

interface AtomNodeSpec {
  name: string;
  inline: boolean;
  view: Component<NodeViewProps>;
  attributes: readonly string[];
  start: (src: string) => number;
  tokenize: (src: string) => { raw: string } | undefined;
  toAttrs: (raw: string) => Record<string, string | number | null> | null;
  toMarkdown: (attrs: NonNullable<JSONContent["attrs"]>) => string;
}

const atomNode = ({
  name,
  inline,
  view,
  attributes,
  start,
  tokenize,
  toAttrs,
  toMarkdown,
}: AtomNodeSpec) => {
  const tag = inline ? "span" : "div";

  return Node.create({
    addAttributes: () =>
      Object.fromEntries(attributes.map((attribute) => [attribute, { default: null }])),
    addNodeView: () => VueNodeViewRenderer(view),
    atom: true,
    draggable: true,
    group: inline ? "inline" : "block",
    inline,
    markdownTokenName: name,
    markdownTokenizer: {
      level: inline ? "inline" : "block",
      name,
      start,
      tokenize: (src: string) => {
        const token = tokenize(src);

        return token && { raw: token.raw, type: name };
      },
    },
    name,
    parseHTML: () => [{ tag: `${tag}[data-type="${name}"]` }],
    parseMarkdown: (token) => {
      const attrs = toAttrs(token.raw ?? "");

      return attrs ? { attrs, type: name } : [];
    },
    renderHTML: ({ HTMLAttributes }) => [
      tag,
      mergeAttributes({ "data-type": name }, HTMLAttributes),
    ],
    renderMarkdown: (node) => toMarkdown(node.attrs ?? {}),
  });
};

const blockTokenize = (parse: (src: string) => { raw: string } | null) => (src: string) => {
  const trimmed = src.trimStart();
  const parsed = parse(trimmed);

  return parsed ? { raw: `${src.slice(0, src.length - trimmed.length)}${parsed.raw}` } : undefined;
};

const entityTagNode = (kind: NewsEntityTagKind) =>
  atomNode({
    attributes: ["label", "slug"],
    inline: true,
    name: `${kind}Tag`,
    start: (src) => newsEntityTagStart(src, kind),
    toAttrs: (raw) => {
      const parsed = parseNewsEntityTag(raw);

      return parsed && { label: parsed.label, slug: parsed.slug };
    },
    toMarkdown: (attrs) =>
      serializeNewsEntityTag({
        kind,
        label: String(attrs.label ?? ""),
        slug: String(attrs.slug ?? ""),
      }),
    tokenize: (src) => {
      const parsed = parseNewsEntityTag(src);

      return parsed?.kind === kind ? { raw: parsed.raw } : undefined;
    },
    view: EntityTagNodeView,
  });

export const newsEditorExtensions = [
  TableKit.configure({ table: { resizable: true } }),
  entityTagNode("player"),
  entityTagNode("team"),
  atomNode({
    attributes: ["url"],
    inline: false,
    name: "tweetTag",
    start: newsTweetTagStart,
    toAttrs: (raw) => {
      const parsed = parseNewsTweetTag(raw.trimStart());

      return parsed && { url: parsed.url };
    },
    toMarkdown: (attrs) => serializeNewsTweetTag(String(attrs.url ?? "")),
    tokenize: blockTokenize(parseNewsTweetTag),
    view: TweetTagNodeView,
  }),
  atomNode({
    attributes: Object.keys(EMPTY_MATCH_BLOCK_ATTRS),
    inline: false,
    name: "matchBlock",
    start: newsMatchTagStart,
    toAttrs: (raw) => {
      const parsed = parseNewsMatchTag(raw.trimStart());

      return parsed && matchBlockNodeAttrs(parsed.block);
    },
    toMarkdown: (attrs) => {
      const block = newsMatchBlockFromAttrs(attrs);

      return block ? serializeNewsMatchTag(block) : "";
    },
    tokenize: blockTokenize(parseNewsMatchTag),
    view: MatchBlockNodeView,
  }),
];
