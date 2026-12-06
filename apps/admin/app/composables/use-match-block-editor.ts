import type { InjectionKey } from "vue";
import type { MatchBlockSelector } from "@sarpbc/types";
import { newsMatchBlockToAttrs } from "@sarpbc/utils";
import type { NewsMatchBlockAttrs } from "@sarpbc/utils";

export const EMPTY_MATCH_BLOCK_ATTRS: Required<NewsMatchBlockAttrs> = {
  ids: null,
  limit: null,
  match: null,
  team: null,
  tournament: null,
};

export const matchBlockNodeAttrs = (block: MatchBlockSelector) => ({
  ...EMPTY_MATCH_BLOCK_ATTRS,
  ...newsMatchBlockToAttrs(block),
});

type EditMatchBlock = (
  block: MatchBlockSelector | null,
  onApply: (block: MatchBlockSelector) => void,
) => void;

const editMatchBlockKey: InjectionKey<EditMatchBlock> = Symbol("editMatchBlock");

export const provideEditMatchBlock = (edit: EditMatchBlock) => {
  provide(editMatchBlockKey, edit);
};

export const useEditMatchBlock = () => {
  const edit = inject(editMatchBlockKey);

  if (!edit) {
    throw new Error("useEditMatchBlock needs an ancestor that calls provideEditMatchBlock");
  }

  return edit;
};
