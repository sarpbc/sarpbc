<script setup lang="ts" generic="T extends RowData">
import { FlexRender, functionalUpdate, useTable } from "@tanstack/vue-table";
import { computed, h } from "vue";

import { useDesignAdapters } from "../adapters.ts";
import { TABLE_FEATURES } from "../table-features.ts";

import type { TableColumn, TableRow, TableSort } from "../types.ts";
import type { TableFeatureSet } from "../table-features.ts";
import type { Column, Header, RowData, RowSelectionState, Updater } from "@tanstack/vue-table";
import type { VNode } from "vue";

import Checkbox from "./Checkbox.vue";
import ScrollArea from "./ScrollArea.vue";
import Spinner from "./Spinner.vue";

const {
  canCheck = null,
  caption = null,
  columns,
  data,
  fit = false,
  loading = false,
  onSelect = null,
  rowId = null,
  selection = null,
  sorting = null,
  sticky = false,
} = defineProps<{
  canCheck?: ((row: T) => boolean) | null;
  caption?: string | null;
  columns: TableColumn<T>[];
  // WARNING: pass data by reference: TanStack recomputes rows whenever its identity changes.
  data: T[];
  fit?: boolean;
  loading?: boolean;
  onSelect?: ((event: MouseEvent, row: TableRow<T>) => void) | null;
  rowId?: ((row: T) => string) | null;
  selection?: string[] | null;
  sorting?: TableSort | null;
  sticky?: boolean;
}>();

const emit = defineEmits<{
  "update:selection": [ids: string[]];
  "update:sorting": [sort: TableSort];
}>();

defineSlots<
  Record<`${string}-cell`, (props: { row: TableRow<T> }) => VNode[]> & {
    empty?: () => VNode[];
  }
>();

const adapters = useDesignAdapters();

const INTERACTIVE = "a, button, input, select, textarea, label, [role='menuitem']";

const selectRow = (event: MouseEvent, row: TableRow<T>) => {
  if (event.target instanceof Element && event.target.closest(INTERACTIVE) !== null) {
    return;
  }

  onSelect?.(event, row);
};

const isSortable = (header: Header<TableFeatureSet, T>) =>
  sorting !== null && header.column.columnDef.enableSorting !== false;

const ariaSort = (header: Header<TableFeatureSet, T>) => {
  const direction = sorting?.desc === true ? "descending" : "ascending";

  return sorting?.id === header.column.id ? direction : undefined;
};

const sortBy = (header: Header<TableFeatureSet, T>) => {
  const { id } = header.column;

  const desc =
    sorting?.id === id ? !sorting.desc : (header.column.columnDef.sortDescFirst ?? false);

  emit("update:sorting", { desc, id });
};

const alignOf = (column: Column<TableFeatureSet, T>) => column.columnDef.meta?.align ?? "start";

const fills = (column: Column<TableFeatureSet, T>) =>
  (fit && column.columnDef.meta?.fill === true) || undefined;

const isWide = (column: Column<TableFeatureSet, T>) =>
  (fit && column.columnDef.meta?.wide === true) || undefined;

const fillShare = computed(() =>
  fit
    ? {
        "--sb-table-fill": `${100 / Math.max(1, columns.filter(({ meta }) => meta?.fill).length)}%`,
      }
    : undefined,
);

const headerState = (all: boolean, some: boolean) => {
  if (all) {
    return true;
  }

  return some ? "indeterminate" : false;
};

const checkColumn: TableColumn<T> = {
  cell: ({ row }) =>
    h(Checkbox, {
      ariaLabel: adapters.translate("selectRow"),
      disabled: !row.getCanSelect(),
      modelValue: row.getIsSelected(),
      "onUpdate:modelValue": (value: boolean | "indeterminate") => {
        row.toggleSelected(value === true);
      },
    }),
  enableSorting: false,
  header: ({ table: instance }) =>
    h(Checkbox, {
      ariaLabel: adapters.translate("selectAllRows"),
      disabled: !instance.getRowModel().rows.some((row) => row.getCanSelect()),
      modelValue: headerState(instance.getIsAllRowsSelected(), instance.getIsSomeRowsSelected()),
      "onUpdate:modelValue": (value: boolean | "indeterminate") => {
        instance.toggleAllRowsSelected(value === true);
      },
    }),
  id: "sb-check",
};

const visibleColumns = computed(() => (selection === null ? columns : [checkColumn, ...columns]));

const rowSelection = computed<RowSelectionState>(() =>
  Object.fromEntries((selection ?? []).map((id) => [id, true])),
);

const updateSelection = (updater: Updater<RowSelectionState>) => {
  const next = functionalUpdate(updater, rowSelection.value);

  emit(
    "update:selection",
    Object.keys(next).filter((id) => next[id]),
  );
};

const table = useTable<TableFeatureSet, T>({
  columns: visibleColumns,
  data: computed(() => data),
  enableRowSelection: (row) => canCheck?.(row.original) ?? true,
  features: TABLE_FEATURES,
  getRowId: (row, index) => rowId?.(row) ?? String(index),
  manualSorting: true,
  onRowSelectionChange: updateSelection,
  state: computed(() => ({ rowSelection: rowSelection.value })),
});
</script>

<template>
  <component
    :is="fit ? 'div' : ScrollArea"
    v-bind="fit ? {} : { orientation: 'both' }"
    class="sb-table"
    :data-fit="fit || undefined"
    :data-sticky="sticky || undefined"
  >
    <table class="sb-table__base" :style="fillShare">
      <caption v-if="caption !== null" class="sb-table__caption">
        {{ caption }}
      </caption>
      <thead class="sb-table__head" :data-loading="loading || undefined">
        <tr v-for="group in table.getHeaderGroups()" :key="group.id">
          <th
            v-for="header in group.headers"
            :key="header.id"
            scope="col"
            class="sb-table__th"
            :data-align="alignOf(header.column)"
            :data-fill="fills(header.column)"
            :data-wide="isWide(header.column)"
            :data-check="header.column.id === checkColumn.id || undefined"
            :aria-sort="ariaSort(header)"
          >
            <button
              v-if="!header.isPlaceholder && isSortable(header)"
              type="button"
              class="sb-table__sort"
              :data-active="sorting?.id === header.column.id || undefined"
              @click="sortBy(header)"
            >
              <FlexRender :header="header" />
              <component
                :is="adapters.icon"
                v-if="sorting?.id === header.column.id"
                :name="sorting?.desc ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up'"
                class="sb-table__sort-icon"
              />
            </button>
            <FlexRender v-else-if="!header.isPlaceholder" :header="header" />
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in table.getRowModel().rows"
          :key="row.id"
          class="sb-table__row"
          :data-selectable="onSelect !== null || undefined"
          :data-checked="row.getIsSelected() || undefined"
          @click="selectRow($event, row)"
        >
          <component
            :is="cell.column.columnDef.meta?.rowHeader ? 'th' : 'td'"
            v-for="cell in row.getAllCells()"
            :key="cell.id"
            :scope="cell.column.columnDef.meta?.rowHeader ? 'row' : undefined"
            class="sb-table__td"
            :data-align="alignOf(cell.column)"
            :data-fill="fills(cell.column)"
            :data-wide="isWide(cell.column)"
            :data-sorted="sorting?.id === cell.column.id || undefined"
            :data-check="cell.column.id === checkColumn.id || undefined"
          >
            <slot :name="`${cell.column.id}-cell`" :row="row">
              <FlexRender :cell="cell" />
            </slot>
          </component>
        </tr>
        <tr v-if="table.getRowModel().rows.length === 0">
          <td :colspan="visibleColumns.length" class="sb-table__empty">
            <Spinner v-if="loading" class="sb-table__spinner" />
            <slot v-else name="empty" />
          </td>
        </tr>
      </tbody>
    </table>
  </component>
</template>

<style scoped>
@layer components {
  .sb-table__base {
    min-width: 100%;
    border-collapse: collapse;
  }

  .sb-table__caption {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .sb-table[data-sticky] .sb-table__head {
    position: sticky;
    z-index: 2;
    top: var(--sb-sticky-top, 0);
    background: color-mix(in oklab, var(--sb-bg) 75%, transparent);
    backdrop-filter: blur(4px);
  }

  .sb-table[data-fit][data-sticky] .sb-table__head {
    background: var(--sb-bg);
    backdrop-filter: none;
  }

  .sb-table__head[data-loading]::after {
    position: absolute;
    inset-inline: 0;
    height: 1px;
    background: var(--sb-primary);
    content: "";
    animation: sb-pulse 1.5s ease-in-out infinite;
  }

  .sb-table__th,
  .sb-table__td {
    height: 2.25rem;
    padding: 0 0.625rem;
    border-bottom: 1px solid var(--sb-border);
    font-size: var(--sb-control-text);
    font-weight: 400;
    line-height: 1.25rem;
    text-align: start;
    white-space: nowrap;
  }

  .sb-table[data-fit] .sb-table__base {
    width: 100%;
  }

  .sb-table[data-fit] .sb-table__th,
  .sb-table[data-fit] .sb-table__td {
    height: 2.5rem;
    padding: 0 0.375rem;
    border-bottom-color: var(--sb-separator);
  }

  .sb-table[data-fit] :is(.sb-table__th, .sb-table__td):first-child {
    padding-inline-start: 0.5rem;
  }

  .sb-table[data-fit] :is(.sb-table__th, .sb-table__td):last-child {
    padding-inline-end: 0.5rem;
  }

  .sb-table__th[data-fill],
  .sb-table__td[data-fill] {
    width: var(--sb-table-fill);
    min-width: 6rem;
    max-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sb-table__th {
    color: var(--sb-text-highlighted);
    font-weight: 500;
  }

  .sb-table__td {
    color: var(--sb-text-muted);
  }

  .sb-table[data-fit] .sb-table__th {
    color: var(--sb-text-muted);
    font-size: 0.75rem;
    font-weight: 400;
  }

  .sb-table[data-fit] .sb-table__th[aria-sort],
  .sb-table[data-fit] .sb-table__td[data-sorted] {
    color: var(--sb-text-highlighted);
    font-weight: 500;
  }

  .sb-table__th[data-align="end"],
  .sb-table__td[data-align="end"] {
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .sb-table__row:last-child > .sb-table__td {
    border-bottom: 0;
  }

  .sb-table__row[data-selectable] {
    cursor: pointer;
  }

  .sb-table__row[data-checked] {
    background: var(--sb-bg-elevated);
  }

  .sb-table__th[data-check],
  .sb-table__td[data-check] {
    width: 0.875rem;
    padding-inline-end: 0;
  }

  .sb-table__th[data-check] > .sb-checkbox,
  .sb-table__td[data-check] > .sb-checkbox {
    display: flex;
  }

  .sb-table[data-fit] .sb-table__row {
    position: relative;
  }

  .sb-table[data-fit]:not([data-sticky]) {
    container-type: inline-size;
    overflow-x: auto;
  }

  @container (width < 56rem) {
    .sb-table__th[data-wide],
    .sb-table__td[data-wide] {
      display: none;
    }
  }

  @container (width < 30rem) {
    .sb-table[data-fit]:not([data-sticky]) :is(.sb-table__th, .sb-table__td):first-child {
      position: sticky;
      z-index: 2;
      inset-inline-start: 0;
      background: var(--sb-bg);
    }
  }

  .sb-table[data-fit] .sb-table__td:first-child {
    border-start-start-radius: var(--sb-radius-surface);
    border-end-start-radius: var(--sb-radius-surface);
  }

  .sb-table[data-fit] .sb-table__td:last-child {
    border-start-end-radius: var(--sb-radius-surface);
    border-end-end-radius: var(--sb-radius-surface);
  }

  @media (hover: hover) {
    .sb-table[data-fit] .sb-table__row:has(a):hover > .sb-table__td {
      background: var(--sb-bg-elevated);
    }

    .sb-table__row[data-selectable]:hover:not([data-checked]) {
      background: color-mix(in oklab, var(--sb-bg-elevated) 50%, transparent);
    }
  }

  .sb-table__sort {
    position: relative;
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
    vertical-align: top;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .sb-table__th[data-align="end"] .sb-table__sort {
    flex-direction: row-reverse;
  }

  .sb-table__sort:focus-visible {
    outline: 1px solid var(--sb-primary);
    outline-offset: 2px;
  }

  .sb-table__sort-icon {
    flex-shrink: 0;
    width: 0.875rem;
    height: 0.875rem;
  }

  .sb-table[data-fit] .sb-table__sort-icon {
    width: 0.625rem;
    height: 0.625rem;
  }

  .sb-table[data-fit] .sb-table__th[data-align="end"] .sb-table__sort-icon {
    position: absolute;
    inset-inline-end: 100%;
    margin-inline-end: 0.0625rem;
  }

  .sb-table__empty {
    padding: 2rem 0;
    color: var(--sb-text-muted);
    font-size: 0.875rem;
    text-align: center;
  }

  .sb-table__spinner {
    width: 1.25rem;
    height: 1.25rem;
  }
}

/* WARNING: unlayered so it beats the global scrollbar theme of @sarpbc/ui. */
.sb-table {
  scrollbar-color: auto;
}

.sb-table::-webkit-scrollbar {
  width: 0.25rem;
  height: 0.25rem;
}

.sb-table::-webkit-scrollbar-thumb {
  border-radius: 9999px;
  background: var(--sb-text-dimmed);
}

.sb-table::-webkit-scrollbar-thumb:hover {
  background: var(--sb-text-muted);
}

.sb-table::-webkit-scrollbar-track,
.sb-table::-webkit-scrollbar-corner {
  background: transparent;
}

.sb-table::-webkit-scrollbar-button {
  display: none;
}

@supports not selector(::-webkit-scrollbar) {
  .sb-table {
    scrollbar-color: var(--sb-text-dimmed) transparent;
    scrollbar-width: thin;
  }
}
</style>
