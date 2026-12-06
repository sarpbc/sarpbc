import { watchDebounced } from "@vueuse/core";
import type { UnwrapNestedRefs } from "vue";

interface AdminListRange {
  limit: number;
  offset: number;
  search: string;
}

/** A paginated staff list whose rows stay on screen while the next page loads. */
export const useAdminList = <T>(
  key: string,
  fetchPage: (range: AdminListRange) => Promise<{ items: T[]; total: number }>,
  filters: Ref<string>[] = [],
) => {
  const limit = 25;
  const page = ref(1);
  const searchInput = ref("");
  const search = ref("");
  const items = shallowRef<T[]>([]);
  const total = ref(0);

  const { status, data, error, refresh } = useLazyAsyncData(
    () => [key, search.value, page.value, ...filters.map((filter) => filter.value)].join("-"),
    async () => await fetchPage({ limit, offset: (page.value - 1) * limit, search: search.value }),
    { server: false, watch: [page, search, ...filters] },
  );

  watchDebounced(
    searchInput,
    (value) => {
      search.value = value.trim();
    },
    { debounce: SEARCH_DEBOUNCE_MS },
  );

  watch([search, ...filters], () => {
    page.value = 1;
  });

  watch(
    status,
    (s) => {
      if (s === "success" && data.value) {
        items.value = data.value.items;
        total.value = data.value.total;
      }
    },
    { immediate: true },
  );

  return { error, items, limit, page, refresh, search, searchInput, status, total };
};

export type AdminList<T> = UnwrapNestedRefs<ReturnType<typeof useAdminList<T>>>;
