<script lang="ts" setup>
import type { LiveStreamer } from "@sarpbc/types";

const { streamer } = defineProps<{
  streamer: LiveStreamer;
}>();

const { t, locale } = useI18n();

const viewerFormatter = computed(
  () => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1, notation: "compact" }),
);

const viewerPlurals = computed(() => new Intl.PluralRules(locale.value));

const viewers = computed(() =>
  t(
    "components.streamer.viewers",
    { count: viewerFormatter.value.format(streamer.viewerCount) },
    viewerPlurals.value.select(streamer.viewerCount) === "one" ? 1 : 2,
  ),
);

const linkLabel = computed(() =>
  t("components.streamer.linkLabel", {
    name: streamer.displayName,
    title: streamer.title,
    viewers: viewers.value,
  }),
);
</script>

<template>
  <HubListItem
    :to="streamer.url"
    target="_blank"
    rel="noopener noreferrer"
    :title="streamer.title"
    :aria-label="linkLabel"
    class="min-w-0 gap-3"
  >
    <span class="flex min-w-0 flex-1 flex-col">
      <span class="truncate text-sm font-medium text-default group-hover:text-highlighted">
        {{ streamer.displayName }}
      </span>
      <span class="truncate text-xs text-muted">{{ streamer.title }}</span>
    </span>
    <span class="shrink-0 text-xs text-muted tabular-nums">
      {{ viewerFormatter.format(streamer.viewerCount) }}
    </span>
  </HubListItem>
</template>
