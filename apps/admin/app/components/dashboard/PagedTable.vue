<script setup lang="ts" generic="T extends { id: string }">
import type { TableColumn, TableRow } from "@sarpbc/design";
import { getApiErrorMessage } from "@sarpbc/utils";
import type { VNode } from "vue";

const {
  list,
  to = null,
  loadError = null,
  alwaysCount = false,
} = defineProps<{
  list: AdminList<T>;
  columns: TableColumn<T>[];
  count: string;
  to?: ((item: T) => string) | null;
  loadError?: string | null;
  alwaysCount?: boolean;
}>();

const slots = defineSlots<
  Record<`${string}-cell`, (props: { row: TableRow<T> }) => VNode[]> & { empty: () => VNode[] }
>();

const localePath = useLocalePath();

const cellSlots = Object.keys(slots).filter((name): name is `${string}-cell` =>
  name.endsWith("-cell"),
);

const navigate = (target: (item: T) => string) => (event: MouseEvent, row: TableRow<T>) => {
  event.preventDefault();
  void navigateTo(localePath(target(row.original)));
};
</script>

<template>
  <SErrorState
    v-if="list.status === 'error'"
    :message="getApiErrorMessage(list.error) ?? loadError ?? $t('common.loadFailed')"
    @retry="list.refresh()"
  />
  <ClientOnly v-else>
    <STable
      :data="list.items"
      :columns="columns"
      sticky
      :loading="list.status === 'pending'"
      :on-select="to ? navigate(to) : null"
    >
      <template #empty>
        <slot name="empty" />
      </template>
      <template v-for="name in cellSlots" #[name]="{ row }">
        <slot :name="name" :row="row" />
      </template>
    </STable>
    <div
      v-if="
        alwaysCount ? list.status !== 'pending' && list.items.length > 0 : list.total > list.limit
      "
      class="mt-4 flex w-full flex-row items-center justify-between gap-4"
    >
      <span class="text-muted">{{ count }}</span>
      <SPagination
        v-if="list.total > list.limit"
        v-model:page="list.page"
        :total="list.total"
        :items-per-page="list.limit"
      />
    </div>
  </ClientOnly>
</template>
