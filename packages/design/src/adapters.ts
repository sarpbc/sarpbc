import { defineComponent, h, inject } from "vue";

import type { Component, InjectionKey } from "vue";

export const DESIGN_MESSAGES = {
  breadcrumb: "Breadcrumb",
  close: "Close",
  nextPage: "Next page",
  pagination: "Pagination",
  previousPage: "Previous page",
  retry: "Retry",
  selectAllRows: "Select all rows",
  selectRow: "Select this row",
} as const;

export type DesignMessage = keyof typeof DESIGN_MESSAGES;

export interface DesignAdapters {
  icon: Component;
  link: Component;
  translate: (message: DesignMessage) => string;
}

const PlainIcon = defineComponent({
  name: "SPlainIcon",
  props: { name: { required: true, type: String } },
  setup: (props) => () => h("span", { "aria-hidden": "true", "data-icon": props.name }),
});

export const AnchorLink = defineComponent({
  name: "SAnchorLink",
  props: { to: { required: true, type: String } },
  setup:
    (props, { slots }) =>
    () =>
      h("a", { href: props.to }, slots.default?.()),
});

export const DESIGN_ADAPTERS: InjectionKey<DesignAdapters> = Symbol("sarpbc-design-adapters");

export const useDesignAdapters = () =>
  inject(DESIGN_ADAPTERS, {
    icon: PlainIcon,
    link: AnchorLink,
    translate: (message) => DESIGN_MESSAGES[message],
  });
