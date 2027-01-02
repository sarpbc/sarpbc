import type { ColumnDef, Row, RowData } from "@tanstack/vue-table";

import type { TableFeatureSet } from "./table-features.ts";

export const BUTTON_VARIANTS = ["primary", "secondary", "tertiary"] as const;

export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

export const BUTTON_SIZES = ["sm", "md", "lg"] as const;

export type ButtonSize = (typeof BUTTON_SIZES)[number];

export const BADGE_COLORS = ["neutral", "info", "success", "warning", "danger"] as const;

export type BadgeColor = (typeof BADGE_COLORS)[number];

export type KbdSize = "sm" | "md";

export interface TabLink {
  active: boolean;
  label: string;
  to: string | object;
}

export const LINK_VARIANTS = ["primary", "secondary", "accent"] as const;

export type LinkVariant = (typeof LINK_VARIANTS)[number];

export type OverlaySide = "top" | "right" | "bottom" | "left";

export type OverlayAlign = "start" | "center" | "end";

export type ScrollOrientation = "vertical" | "horizontal" | "both";

export type ModalSize = "md" | "lg" | "xl" | "2xl" | "full";

export interface MenuItem {
  danger?: boolean;
  disabled?: boolean;
  icon?: string;
  label: string;
  onSelect: () => void;
}

export type AvatarSize = "xs" | "sm" | "lg";

export type SelectValue = string | number;

export interface SelectOption<T extends SelectValue = SelectValue> {
  ariaLabel?: string;
  description?: string;
  disabled?: boolean;
  label: string;
  value: T;
}

export type RadioStatus = "success" | "danger";

export interface SelectGroup<T extends SelectValue = SelectValue> {
  label: string;
  options: readonly SelectOption<T>[];
}

export type TableColumn<T extends RowData> = ColumnDef<TableFeatureSet, T>;

export type TableRow<T extends RowData> = Row<TableFeatureSet, T>;

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface NavigationItem {
  active?: boolean;
  icon?: string;
  label: string;
  target?: "_blank";
  to: string;
}

export type ToastColor = "success" | "info" | "warning" | "danger";

export interface ToastMessage {
  color: ToastColor;
  description?: string;
  title: string;
}

export interface CommandItem {
  icon?: string;
  id: string;
  image?: string;
  label: string;
  loading?: boolean;
  onSelect: () => void;
  suffix?: string;
}

export interface CommandGroup {
  id: string;
  items: readonly CommandItem[];
  label: string;
  remote?: boolean;
}

export interface ActionItem {
  danger?: boolean;
  description?: string;
  label: string;
  selected?: boolean;
  value: string;
}

export interface TableSort {
  desc: boolean;
  id: string;
}
