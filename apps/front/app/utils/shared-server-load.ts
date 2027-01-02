const FRESH_MS = 30_000;
const COLD_BUDGET_MS = 150;

interface SharedEntry<T> {
  value?: T;
  freshUntil: number;
  pending?: Promise<T>;
}

const coldBudget = async () => {
  // oxlint-disable-next-line promise/avoid-new -- the module also loads in the browser, so node:timers/promises is unavailable
  await new Promise((resolve) => {
    setTimeout(resolve, COLD_BUDGET_MS);
  });

  return null;
};

export const createSharedServerLoad = <T>(load: () => Promise<T>) => {
  const entry: SharedEntry<T> = { freshUntil: 0 };

  const refresh = async () => {
    entry.pending ??= load()
      .then((value) => {
        entry.value = value;
        entry.freshUntil = Date.now() + FRESH_MS;

        return value;
      })
      .finally(() => {
        entry.pending = undefined;
      });

    return await entry.pending;
  };

  const refreshInBackground = async () => {
    try {
      await refresh();
    } catch (error) {
      console.error("Error refreshing shared server data:", error);
    }
  };

  return async () => {
    if (entry.value === undefined) {
      return await Promise.race([refresh(), coldBudget()]);
    }

    if (entry.freshUntil <= Date.now()) {
      void refreshInBackground();
    }

    return entry.value;
  };
};
