import {
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/vue-table";

/**
 * Per-column presentation: numbers align at the end; a row header names the row for screen readers;
 * in a fitted table, fill columns share the width left and truncate their content, and wide columns
 * only show when the table is at least 56rem wide.
 */
export interface TableColumnMeta {
  align?: "start" | "end";
  rowHeader?: boolean;
  fill?: boolean;
  wide?: boolean;
}

/** The TanStack features every Table registers: checkbox selection and parent-driven sorting. */
export const TABLE_FEATURES = tableFeatures({
  columnMeta: metaHelper<TableColumnMeta>(),
  rowSelectionFeature,
  rowSortingFeature,
});

export type TableFeatureSet = typeof TABLE_FEATURES;
