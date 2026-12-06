import { watchDebounced } from "@vueuse/core";

/** Searches as the query changes, debounced, and reports failures. */
export const useDebouncedSearch = <T>(search: (query: string) => Promise<T[]>) => {
  const reportError = useReportError();
  const query = ref("");
  const results = shallowRef<T[]>([]);
  const searching = ref(false);
  const searched = ref(false);

  watchDebounced(
    query,
    async (value) => {
      const trimmed = value.trim();

      if (!trimmed) {
        results.value = [];
        searched.value = false;

        return;
      }

      searching.value = true;

      try {
        results.value = await search(trimmed);
        searched.value = true;
      } catch (searchError) {
        results.value = [];
        reportError(searchError);
      } finally {
        searching.value = false;
      }
    },
    { debounce: SEARCH_DEBOUNCE_MS },
  );

  return { query, results, searched, searching };
};
