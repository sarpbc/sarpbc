import type { Player, Team } from "@sarpbc/types";
import { computed, ref, shallowRef, watch } from "vue";

type EntityTagState<T> =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "error" }
  | { status: "ready"; data: T };

export const teamTagCache = new Map<string, Promise<Team | null>>();

export const playerTagCache = new Map<string, Promise<Player | null>>();

export const useEntityTag = <T>(
  cache: Map<string, Promise<T | null>>,
  slug: string,
  load: () => Promise<T | null>,
) => {
  const open = ref(false);
  const state = shallowRef<EntityTagState<T>>({ status: "idle" });
  const data = computed(() => (state.value.status === "ready" ? state.value.data : null));

  watch(open, async (isOpen) => {
    if (!isOpen || state.value.status === "pending" || state.value.status === "ready") {
      return;
    }

    state.value = { status: "pending" };
    const request = cache.get(slug) ?? load();
    cache.set(slug, request);

    try {
      const loaded = await request;
      state.value = loaded === null ? { status: "error" } : { data: loaded, status: "ready" };
    } catch {
      cache.delete(slug);
      state.value = { status: "error" };
    }
  });

  return { data, open, state };
};
