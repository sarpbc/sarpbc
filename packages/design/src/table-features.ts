import {
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/vue-table";

export interface TableColumnMeta {
  align?: "start" | "end";
  rowHeader?: boolean;
  fill?: boolean;
  wide?: boolean;
}

export const TABLE_FEATURES = tableFeatures({
  columnMeta: metaHelper<TableColumnMeta>(),
  rowSelectionFeature,
  rowSortingFeature,
});

export type TableFeatureSet = typeof TABLE_FEATURES;
