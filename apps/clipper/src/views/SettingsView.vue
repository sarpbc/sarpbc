<script setup lang="ts">
import {
  Button as SButton,
  Checkbox as SCheckbox,
  FormField as SFormField,
  Input as SInput,
  RadioGroup as SRadioGroup,
  Select as SSelect,
  Switch as SSwitch,
} from "@sarpbc/design";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { QUALITIES, QUEUES, SCOPES } from "../api.ts";
import type { Queue, Settings } from "../api.ts";
import { LOCALES, isLocale } from "../i18n.ts";

const settings = defineModel<Settings>({ required: true });

const emit = defineEmits<{ locale: [locale: string] }>();

const { locale, t } = useI18n();

const scopes = computed(() =>
  SCOPES.map((scope) => ({ label: t(`settings.scope.${scope}`), value: scope })),
);

const BEFORE = [5, 8, 10, 15, 20];
const AFTER = [2, 4, 6, 8];
const FRAME_RATES = [30, 60];

const secondsOf = (values: readonly number[]) =>
  values.map((value) => ({ label: t("settings.seconds", { seconds: value }), value }));

const qualities = computed(() =>
  QUALITIES.map((quality) => ({ label: t(`settings.quality.${quality}`), value: quality })),
);

const frameRates = FRAME_RATES.map((value) => ({ label: String(value), value }));

const languages = LOCALES.map((option) => ({ label: option.label, value: option.code }));

const language = computed({
  get: () => locale.value,
  set: (code) => {
    if (isLocale(code)) {
      emit("locale", code);
    }
  },
});

const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
  settings.value = { ...settings.value, [key]: value };
};

const MODIFIER_CODES = /^(?:Alt|Control|Meta|Shift)(?:Left|Right)$/u;

const capturing = ref(false);

const shortcutLabel = computed(() =>
  capturing.value
    ? t("settings.shortcutPrompt")
    : settings.value.clipShortcut.replaceAll(/Key|Digit/gu, "").replaceAll("+", " + "),
);

const capture = (event: KeyboardEvent) => {
  event.preventDefault();
  event.stopPropagation();

  if (MODIFIER_CODES.test(event.code)) {
    return;
  }

  removeEventListener("keydown", capture, true);
  capturing.value = false;

  if (event.code === "Escape") {
    return;
  }

  const keys = [
    ...(event.ctrlKey ? ["Ctrl"] : []),
    ...(event.altKey ? ["Alt"] : []),
    ...(event.shiftKey ? ["Shift"] : []),
    event.code,
  ];

  update("clipShortcut", keys.join("+"));
};

const startCapture = () => {
  capturing.value = true;
  addEventListener("keydown", capture, true);
};

onBeforeUnmount(() => {
  removeEventListener("keydown", capture, true);
});

const setQueue = (queue: Queue, recorded: boolean) => {
  update(
    "recordedQueues",
    QUEUES.filter((candidate) =>
      candidate === queue ? recorded : settings.value.recordedQueues.includes(candidate),
    ),
  );
};

const autostart = ref(false);

const setAutostart = async (enabled: boolean) => {
  await (enabled ? enable() : disable());
  autostart.value = enabled;
};

onMounted(async () => {
  autostart.value = await isEnabled();
});
</script>

<template>
  <section class="settings">
    <header class="settings__head">
      <SButton variant="tertiary" icon="i-lucide-arrow-left" :label="t('clip.back')" to="#/" />
      <h1>{{ t("settings.title") }}</h1>
    </header>

    <div class="settings__group">
      <SFormField
        class="settings__player"
        :label="t('settings.player')"
        :help="t('settings.playerHint')"
      >
        <SInput
          :model-value="settings.playerName"
          autocomplete="off"
          spellcheck="false"
          @update:model-value="update('playerName', $event)"
        />
      </SFormField>

      <SFormField class="settings__scope" :label="t('settings.scope.label')">
        <SRadioGroup
          :model-value="settings.scope"
          orientation="horizontal"
          :items="scopes"
          @update:model-value="$event !== null && update('scope', $event)"
        />
      </SFormField>

      <SSwitch
        class="settings__row"
        :model-value="settings.includeReplay"
        :label="t('settings.replay')"
        @update:model-value="update('includeReplay', $event)"
      />

      <SFormField class="settings__queues" :label="t('settings.queues')">
        <div class="settings__checks">
          <SCheckbox
            v-for="queue in QUEUES"
            :key="queue"
            :model-value="settings.recordedQueues.includes(queue)"
            :label="t(`mode.${queue}`)"
            @update:model-value="setQueue(queue, $event === true)"
          />
        </div>
      </SFormField>

      <div class="settings__key">
        <span>{{ t("settings.manualClip") }}</span>
        <SButton variant="secondary" :label="shortcutLabel" @click="startCapture" />
      </div>
    </div>

    <div class="settings__group">
      <SFormField class="settings__row" :label="t('settings.before')">
        <SSelect
          :model-value="settings.secondsBefore"
          :items="secondsOf(BEFORE)"
          @update:model-value="update('secondsBefore', $event)"
        />
      </SFormField>

      <SFormField class="settings__row" :label="t('settings.after')">
        <SSelect
          :model-value="settings.secondsAfter"
          :items="secondsOf(AFTER)"
          @update:model-value="update('secondsAfter', $event)"
        />
      </SFormField>

      <SFormField class="settings__row" :label="t('settings.frameRate')">
        <SSelect
          :model-value="settings.frameRate"
          :items="frameRates"
          @update:model-value="update('frameRate', $event)"
        />
      </SFormField>

      <SFormField class="settings__row" :label="t('settings.quality.label')">
        <SSelect
          :model-value="settings.quality"
          :items="qualities"
          @update:model-value="update('quality', $event)"
        />
      </SFormField>
    </div>

    <div class="settings__group">
      <SSwitch
        class="settings__row"
        :model-value="autostart"
        :label="t('settings.autostart')"
        @update:model-value="setAutostart"
      />

      <SFormField class="settings__row" :label="t('settings.language')">
        <SSelect v-model="language" :items="languages" />
      </SFormField>

      <SFormField class="settings__row" :label="t('settings.folder')">
        <div class="settings__folder">
          <code>{{ settings.libraryDir }}</code>
          <SButton
            variant="secondary"
            icon="i-lucide-folder-open"
            :aria-label="t('settings.openFolder')"
            @click="revealItemInDir(settings.libraryDir)"
          />
        </div>
      </SFormField>
    </div>
  </section>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 640px;
  margin-inline: auto;
  padding: 24px;
}

.settings__head {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 4px;
}

.settings__group {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 18px 16px;
  border-radius: var(--sb-radius-surface);
  background: var(--sb-bg-muted);
}

.sb-form-field.settings__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
}

.settings__row :deep(.sb-form-field__control) {
  margin-top: 0;
}

.sb-switch.settings__row {
  display: flex;
  flex-direction: row-reverse;
  justify-content: space-between;
}

.settings__group :deep(.sb-form-field__label),
.settings__group :deep(.sb-switch__label) {
  color: var(--sb-text-highlighted);
  font-weight: 600;
}

.settings__group :deep(:is(.sb-input__field, .sb-select)) {
  background: var(--sb-bg-elevated);
}

.settings__scope :deep(.sb-form-field__control) {
  margin-top: 10px;
}

.settings__scope :deep(.sb-radio-group) {
  gap: 8px;
}

.settings__scope :deep(.sb-radio) {
  flex: 1;
  min-height: 2.5rem;
  background: var(--sb-bg-elevated);
  font-weight: 600;
  transition:
    transform 0.3s var(--clip-spring),
    filter 0.2s,
    color 0.2s,
    background-color 0.2s;
}

.settings__scope :deep(.sb-radio:hover) {
  filter: brightness(0.82);
}

.settings__scope :deep(.sb-radio:active) {
  transform: scale(0.96);
}

.settings__scope :deep(.sb-radio[data-state="checked"]) {
  background: var(--sb-text-highlighted);
  color: var(--sb-bg);
}

.sb-form-field.settings__player {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.settings__player :deep(.sb-form-field__control) {
  order: 1;
  margin-top: 8px;
}

.settings__player :deep(.sb-input) {
  width: 100%;
}

.settings__player :deep(.sb-form-field__message) {
  margin: 0;
  font-size: 12.5px;
}

.settings__checks {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 20px;
  margin-top: 6px;
}

.settings__key {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--sb-text-highlighted);
  font-weight: 600;
}

.settings__folder {
  display: flex;
  gap: 12px;
  align-items: center;
}

.settings__folder code {
  overflow-wrap: anywhere;
  color: var(--sb-text-muted);
}
</style>
