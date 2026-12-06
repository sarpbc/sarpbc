const SYNC_ICONS = {
  error: "i-fluent-dismiss-circle-24-regular",
  idle: "i-fluent-arrow-sync-24-regular",
  success: "i-fluent-checkmark-24-regular",
};

type SyncState = keyof typeof SYNC_ICONS;

export const syncIcon = (state: SyncState) => SYNC_ICONS[state];

export const useTournamentSyncFeedback = () => {
  const reportError = useReportError();
  const syncingId = ref<string | null>(null);
  const states = ref(new Map<string, SyncState>());

  const run = async (id: string, afterSuccess: () => Promise<void>) => {
    syncingId.value = id;

    try {
      await syncTournament(id);
      states.value = new Map(states.value).set(id, "success");
    } catch (error) {
      states.value = new Map(states.value).set(id, "error");
      reportError(error);

      return;
    } finally {
      syncingId.value = null;
    }

    await afterSuccess().catch(reportError);
  };

  return {
    failedFor: (id: string) => states.value.get(id) === "error",
    iconFor: (id: string) => syncIcon(states.value.get(id) ?? "idle"),
    run,
    syncingId,
  };
};
