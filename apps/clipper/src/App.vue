<script setup lang="ts">
import {
  AnchorLink,
  Button as SButton,
  DESIGN_ADAPTERS,
  DESIGN_MESSAGES,
  Toaster as SToaster,
  useToast,
} from "@sarpbc/design";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { reducedMotion } from "./actions.ts";
import { getSettings, getStatus, listClips, localize, saveSettings } from "./api.ts";
import type { Clip, Settings, Status } from "./api.ts";
import AppIcon from "./AppIcon.vue";
import { isLocale, setLocale } from "./i18n.ts";
import ClipView from "./views/ClipView.vue";
import LibraryView from "./views/LibraryView.vue";
import SettingsView from "./views/SettingsView.vue";

const STATUS_REFRESH = 5000;

const { locale, t } = useI18n();
const toast = useToast();
const appWindow = getCurrentWindow();

provide(DESIGN_ADAPTERS, {
  icon: AppIcon,
  link: AnchorLink,
  translate: (message) => t(`design.${message}`, DESIGN_MESSAGES[message]),
});

const readRoute = () => location.hash.replace(/^#\/?/u, "");

const route = ref(readRoute());
const clips = ref<Clip[] | null>(null);
const clipsFailed = ref(false);
const settings = ref<Settings | null>(null);
const status = ref<Status | null>(null);

const openClip = computed(() => {
  const id = /^clip\/(?<id>.+)$/u.exec(route.value)?.groups?.id;

  return clips.value?.find((clip) => clip.id === id) ?? null;
});

const recorder = computed(() => {
  if (status.value === null) {
    return null;
  }

  if (status.value.recorder === "recording") {
    return { label: t("status.recording"), state: "recording" };
  }

  if (status.value.saving) {
    return { label: t("status.saving"), state: "busy" };
  }

  return status.value.recorder === "connected"
    ? { label: t("status.connected"), state: "ready" }
    : { label: t("status.waitingForGame"), state: "idle" };
});

const needsRestart = computed(
  () =>
    status.value !== null && status.value.gameRunning && status.value.recorder === "waitingForGame",
);

const loadClips = async () => {
  clipsFailed.value = false;

  try {
    clips.value = await listClips();
  } catch {
    clipsFailed.value = true;
  }
};

const loadStatus = async () => {
  status.value = await getStatus();
};

const syncRoute = () => {
  if (reducedMotion.matches) {
    route.value = readRoute();

    return;
  }

  document.startViewTransition(async () => {
    route.value = readRoute();
    await nextTick();
  });
};

const forget = (id: string) => {
  clips.value = clips.value?.filter((clip) => clip.id !== id) ?? null;
};

const closeDeletedClip = (id: string) => {
  location.hash = "#/";
  forget(id);
};

const changeLocale = (code: string) => {
  if (isLocale(code)) {
    setLocale(code);
  }
};

watch(
  settings,
  async (value, previous) => {
    if (value === null || previous === null) {
      return;
    }

    try {
      await saveSettings(value);
    } catch (error) {
      toast.add({ color: "danger", description: String(error), title: t("settings.saveFailed") });
      settings.value = await getSettings();
    }
  },
  { deep: true },
);

watch(
  locale,
  () =>
    localize({
      clipsReady: t("notify.clipsReady", { count: "{count}" }),
      recordingFailed: t("notify.recordingFailed"),
      savingFailed: t("notify.savingFailed"),
      trayOpen: t("tray.open"),
      trayQuit: t("tray.quit"),
    }),
  { immediate: true },
);

const reportFailure = (title: string, description: string) => {
  toast.add({ color: "danger", description, title });
};

const stopListening: (() => void)[] = [];
let statusTimer = 0;

onMounted(async () => {
  addEventListener("hashchange", syncRoute);
  statusTimer = window.setInterval(loadStatus, STATUS_REFRESH);
  stopListening.push(
    await listen("clips-changed", loadClips),
    await listen("status-changed", loadStatus),
    await listen<string>("recording-failed", (event) =>
      reportFailure(t("notify.recordingFailed"), event.payload),
    ),
    await listen<string>("saving-failed", (event) =>
      reportFailure(t("notify.savingFailed"), event.payload),
    ),
  );
  settings.value = await getSettings();
  await Promise.all([loadClips(), loadStatus()]);
});

onBeforeUnmount(() => {
  removeEventListener("hashchange", syncRoute);
  clearInterval(statusTimer);

  for (const stop of stopListening) {
    stop();
  }
});
</script>

<template>
  <div class="shell">
    <header class="shell__header" data-tauri-drag-region>
      <a class="shell__brand" href="#/" aria-label="sarpbc.org Clipper">
        <img src="/sarpbc.svg" alt="" width="24" height="24" />
      </a>
      <span v-if="recorder !== null" class="status" :data-state="recorder.state" role="status">
        <span v-if="recorder.state === 'recording'" class="status__bars"><i /><i /><i /><i /></span>
        <span v-else class="status__dot" />
        {{ recorder.label }}
      </span>
      <div class="shell__window">
        <SButton
          class="shell__gear"
          variant="tertiary"
          icon="i-lucide-settings"
          :data-active="route === 'settings' || undefined"
          :aria-label="t('nav.settings')"
          :to="route === 'settings' ? '#/' : '#/settings'"
        />
        <SButton
          variant="tertiary"
          icon="i-lucide-minus"
          :aria-label="t('window.minimize')"
          @click="appWindow.minimize()"
        />
        <SButton
          variant="tertiary"
          icon="i-lucide-square"
          :aria-label="t('window.maximize')"
          @click="appWindow.toggleMaximize()"
        />
        <SButton
          variant="tertiary"
          icon="i-lucide-x"
          :aria-label="t('window.close')"
          @click="appWindow.close()"
        />
      </div>
    </header>

    <p v-if="needsRestart" class="shell__notice" role="status">{{ t("status.restartGame") }}</p>

    <main class="shell__main">
      <SettingsView
        v-if="route === 'settings' && settings !== null"
        v-model="settings"
        @locale="changeLocale"
      />
      <ClipView
        v-else-if="openClip !== null && settings !== null"
        :key="openClip.id"
        :clip="openClip"
        @deleted="closeDeletedClip"
      />
      <LibraryView
        v-else
        :clips="clips"
        :failed="clipsFailed"
        @retry="loadClips"
        @deleted="forget"
      />
    </main>

    <SToaster />
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.shell__header {
  display: flex;
  flex: none;
  gap: 16px;
  align-items: center;
  height: 56px;
  padding-inline: 24px 8px;
}

.shell__header > :not(.shell__window, .shell__brand) {
  pointer-events: none;
}

.shell__window {
  display: flex;
  gap: 2px;
  margin-inline-start: auto;
}

.shell__window :deep(.shell__gear) {
  margin-inline-end: 10px;
}

.shell__window :deep(.shell__gear[data-active]) {
  background: var(--sb-text-highlighted);
  color: var(--sb-bg);
}

.shell__window :deep(.sb-button) {
  width: 2.5rem;
  height: 2rem;
  color: var(--sb-text-muted);
}

.shell__window :deep(.sb-button:hover) {
  background: var(--sb-bg-elevated);
  color: var(--sb-text-highlighted);
}

.shell__brand {
  display: flex;
  border-radius: 50%;
}

.shell__brand img {
  filter: brightness(0) invert(1);
  transition: transform 0.6s var(--clip-spring);
}

.shell__brand:hover img {
  transform: rotate(360deg);
}

.status {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 6px 12px 6px 10px;
  border-radius: 999px;
  background: var(--sb-bg-muted);
  color: var(--sb-text-muted);
  font-size: 12.5px;
  font-weight: 600;
}

.status[data-state="recording"] {
  color: var(--sb-text-highlighted);
}

.status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--sb-text-dimmed);
}

.status:is([data-state="ready"], [data-state="busy"]) .status__dot {
  background: var(--sb-text-highlighted);
  animation: status-ping 2s infinite;
}

@keyframes status-ping {
  0% {
    box-shadow: 0 0 0 0 rgb(242 242 243 / 50%);
  }

  70%,
  100% {
    box-shadow: 0 0 0 8px rgb(242 242 243 / 0%);
  }
}

.status__bars {
  display: flex;
  gap: 2px;
  align-items: flex-end;
  height: 12px;
}

.status__bars i {
  width: 3px;
  border-radius: 2px;
  background: var(--clip-accent);
  animation: status-bar 0.7s ease-in-out infinite alternate;
}

.status__bars i:nth-child(2) {
  animation-delay: -0.3s;
}

.status__bars i:nth-child(3) {
  animation-delay: -0.5s;
}

.status__bars i:nth-child(4) {
  animation-delay: -0.15s;
}

@keyframes status-bar {
  from {
    height: 3px;
  }

  to {
    height: 12px;
  }
}

.shell__notice {
  flex: none;
  margin: 0 24px;
  padding: 10px 14px;
  border-radius: var(--sb-radius-surface);
  background: var(--sb-bg-muted);
  color: var(--sb-text-highlighted);
}

.shell__main {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
</style>
