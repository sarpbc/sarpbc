<script lang="ts" setup>
import type { StreamKind, StreamsResponse } from "@sarpbc/types";
import { STREAM_KINDS } from "@sarpbc/types";
import {
  isIso6391Code,
  LANGUAGE_CODE_LENGTH,
  MAX_STREAMS,
  parseStreamUrl,
  STREAM_CHANNEL_MAX_LENGTH,
} from "@sarpbc/utils";

interface StreamRow {
  key: number;
  url: string;
  channel: string;
  language: string;
  kind: StreamKind;
}

const { path, title } = defineProps<{
  path: string;
  title: string;
}>();

const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const toast = useToast();
const reportError = useReportError();

const rows = ref<StreamRow[]>([]);
const inheritedCount = ref(0);
const saving = ref(false);
let nextKey = 0;

const languageNames = computed(
  () => new Intl.DisplayNames([locale.value], { fallback: "none", type: "language" }),
);

const kindOptions = computed(() =>
  STREAM_KINDS.map((kind) => ({ label: t(`page.tournaments.streams.kinds.${kind}`), value: kind })),
);

const normalizeLanguage = (language: string) => language.trim().toLowerCase();

const languageFeedback = (language: string) => {
  const code = normalizeLanguage(language);

  return isIso6391Code(code)
    ? { help: languageNames.value.of(code) }
    : { error: t("page.tournaments.streams.errors.invalid-language") };
};

const urlFeedback = (url: string) => {
  if (!url.trim()) {
    return {};
  }

  const parsed = parseStreamUrl(url);

  return parsed.ok
    ? {
        help: t("page.tournaments.streams.detectedPlatform", {
          platform: t(`page.tournaments.streams.platforms.${parsed.platform}`),
        }),
      }
    : { error: t(`page.tournaments.streams.errors.${parsed.error}`) };
};

const derivedChannel = (url: string) => {
  const parsed = parseStreamUrl(url);

  return parsed.ok ? parsed.channel : null;
};

const channelFeedback = (row: StreamRow) =>
  row.channel.trim() || derivedChannel(row.url) || !row.url.trim()
    ? {}
    : { error: t("page.tournaments.streams.errors.channel-required") };

const canSave = computed(() =>
  rows.value.every(
    (row) =>
      parseStreamUrl(row.url).ok &&
      isIso6391Code(normalizeLanguage(row.language)) &&
      Boolean(row.channel.trim() || derivedChannel(row.url)),
  ),
);

const apply = (response: StreamsResponse) => {
  rows.value = response.streams.map(({ url, channel, language, kind }) => ({
    channel,
    key: (nextKey += 1),
    kind,
    language,
    url,
  }));
  inheritedCount.value = response.inherited.length;
};

const addRow = () => {
  const last = rows.value.at(-1);
  rows.value.push({
    channel: "",
    key: (nextKey += 1),
    kind: last?.kind ?? "official",
    language: last?.language ?? "en",
    url: "",
  });
};

const save = async () => {
  saving.value = true;

  try {
    apply(
      await setStreams(
        path,
        rows.value.map(({ url, channel, language, kind }) => ({
          channel: channel.trim() || undefined,
          kind,
          language: normalizeLanguage(language),
          url,
        })),
      ),
    );
    toast.add({ color: "success", title: t("page.tournaments.streams.saved") });
    open.value = false;
  } catch (error) {
    reportError(error, t("page.tournaments.streams.saveError"));
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <DashboardLoadedModal
    v-model:open="open"
    :title="title"
    size="xl"
    prefix="page.tournaments.streams"
    :load="async () => apply(await getStreams(path))"
  >
    <div class="flex flex-col gap-3">
      <p v-if="rows.length === 0" class="text-sm text-muted">
        {{ t("page.tournaments.streams.empty", { count: inheritedCount }, inheritedCount) }}
      </p>

      <div
        v-for="row in rows"
        :key="row.key"
        class="grid grid-cols-1 gap-2 rounded-surface bg-muted p-3 sm:grid-cols-[minmax(0,1fr)_7rem_10rem_auto] sm:items-start"
      >
        <SFormField
          class="sm:col-span-3"
          :label="t('page.tournaments.streams.url')"
          v-bind="urlFeedback(row.url)"
        >
          <SInput
            v-model="row.url"
            type="url"
            inputmode="url"
            class="w-full"
            :placeholder="t('page.tournaments.streams.urlPlaceholder')"
          />
        </SFormField>

        <SButton
          class="sm:mt-6"
          variant="tertiary"
          danger
          icon="i-fluent-delete-24-regular"
          :aria-label="t('page.tournaments.streams.remove')"
          @click="rows = rows.filter(({ key }) => key !== row.key)"
        />

        <SFormField :label="t('page.tournaments.streams.channel')" v-bind="channelFeedback(row)">
          <SInput
            v-model="row.channel"
            :maxlength="STREAM_CHANNEL_MAX_LENGTH"
            autocomplete="off"
            spellcheck="false"
            class="w-full"
            :placeholder="
              derivedChannel(row.url) ?? t('page.tournaments.streams.channelPlaceholder')
            "
          />
        </SFormField>

        <SFormField
          :label="t('page.tournaments.streams.language')"
          v-bind="languageFeedback(row.language)"
        >
          <SInput
            v-model="row.language"
            :maxlength="LANGUAGE_CODE_LENGTH"
            autocomplete="off"
            spellcheck="false"
            class="w-full"
          />
        </SFormField>

        <SFormField :label="t('page.tournaments.streams.kind')">
          <SSelect v-model="row.kind" :items="kindOptions" class="w-full" />
        </SFormField>
      </div>
    </div>

    <template #secondary="{ blocked }">
      <SButton
        variant="secondary"
        icon="i-fluent-add-24-regular"
        :label="t('page.tournaments.streams.add')"
        :disabled="blocked || rows.length >= MAX_STREAMS"
        @click="addRow"
      />
    </template>
    <template #save="{ blocked }">
      <SButton
        :label="t('page.tournaments.streams.save')"
        :loading="saving"
        :disabled="blocked || !canSave"
        @click="save"
      />
    </template>
  </DashboardLoadedModal>
</template>
