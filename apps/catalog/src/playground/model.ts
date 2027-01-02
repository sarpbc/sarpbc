import type { SelectValue, TableSort } from "@sarpbc/design";
import type { VNode } from "vue";

export type ControlValue = string | number | boolean | null;

export type Control = (
  | { initial: boolean; kind: "boolean"; name: string }
  | { initial: boolean; kind: "toggle"; name: string; value: string }
  | { initial: number | null; kind: "number"; max?: number; min?: number; name: string }
  | { initial: string; kind: "select"; name: string; options: readonly string[] }
  | { initial: string; kind: "text"; name: string }
) & { demo?: boolean; required?: boolean };

export type ControlValues = Readonly<Record<string, ControlValue>>;

export interface VariantState {
  label: string;
  values: ControlValues;
}

export type VariantAxis = string | readonly VariantState[];

export type ModelValue = ControlValue | readonly SelectValue[] | TableSort;

export type Emitted = Event | ModelValue | object | undefined;

type Listener = (...payload: readonly Emitted[]) => void;

export type Bindings = Readonly<Record<string, ModelValue | Listener>>;

export const CATEGORIES = ["Element", "Form", "Data", "Navigation", "Overlay", "Feedback"] as const;

type Category = (typeof CATEGORIES)[number];

export interface Playground {
  category: Category;
  call?: (props: ControlValues) => string;
  controls: readonly Control[];
  description: string;
  events?: readonly string[];
  models?: Readonly<Record<string, ModelValue>>;
  render: (bindings: Bindings, sample: ControlValues) => VNode;
  variants?: { columns?: VariantAxis; rows: VariantAxis };
}

export const SAMPLE_ICON = "i-lucide-circle-dot";

export const SAMPLE_IMAGE = "/sample-avatar.svg";

export const icon = (name: string) =>
  ({
    initial: false,
    kind: "toggle",
    name,
    value: SAMPLE_ICON,
  }) satisfies Control;

export const flag = (name: string, initial = false) =>
  ({
    initial,
    kind: "boolean",
    name,
  }) satisfies Control;

export const text = (name: string, initial = "") =>
  ({ initial, kind: "text", name }) satisfies Control;

export const choice = (name: string, options: readonly string[], initial: string) =>
  ({
    initial,
    kind: "select",
    name,
    options,
  }) satisfies Control;

export const number = (
  name: string,
  initial: number | null,
  bounds: { max?: number; min?: number } = {},
) => ({ initial, kind: "number", name, ...bounds }) satisfies Control;

export const listenerOf = (event: string) => `on${event.charAt(0).toUpperCase()}${event.slice(1)}`;

export const required = (control: Control) => ({ ...control, required: true }) satisfies Control;

export const demo = (control: Control) => ({ ...control, demo: true }) satisfies Control;

export const OVERLAY_SIDES = ["top", "right", "bottom", "left"] as const;

export const OVERLAY_ALIGNS = ["start", "center", "end"] as const;

export const propValue = (control: Control, value: ControlValue) => {
  if (control.required === true || control.demo === true) {
    return value === "" ? null : value;
  }

  switch (control.kind) {
    case "boolean": {
      return value === control.initial ? null : value;
    }

    case "toggle": {
      return value === true ? control.value : null;
    }

    case "number":
    case "select": {
      return value === control.initial ? null : value;
    }

    case "text": {
      return value === "" ? null : value;
    }

    default: {
      return control satisfies never;
    }
  }
};

export const statesOf = (control: Control) => {
  switch (control.kind) {
    case "boolean":
    case "toggle": {
      return [false, true].map((on) => ({
        label: `${control.name}: ${String(on)}`,
        values: { [control.name]: on },
      }));
    }

    case "select": {
      return control.options.map((option) => ({
        label: option,
        values: { [control.name]: option },
      }));
    }

    case "number":
    case "text": {
      return [{ label: control.name, values: {} }];
    }

    default: {
      return control satisfies never;
    }
  }
};
