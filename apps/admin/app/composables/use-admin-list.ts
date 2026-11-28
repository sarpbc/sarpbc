interface AdminListRange {
  limit: number;
  offset: number;
  search: string;
}

interface AdminListPage<T> {
  items: T[];
  total: number;
}

export const useAdminList = <T>(
  key: string,
  fetchPage: (range: AdminListRange) => Promise<AdminListPage<T>>,
  filters: Ref<string>[] = [],
) => {
  const limit = 25;
  const page = ref(1);
  const search = ref("");
  const items = shallowRef<T[]>([]);
  const total = ref(0);

  const { status, data, error, refresh } = useLazyAsyncData(
    () => [key, search.value, page.value, ...filters.map((filter) => filter.value)].join("-"),
    async () => await fetchPage({ limit, offset: (page.value - 1) * limit, search: search.value }),
    { server: false, watch: [page, search, ...filters] },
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

  return { error, items, limit, page, refresh, search, status, total };
};
