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
    viewers: viewers.value,
  }),
);
</script>

<template>
  <HubListItem
    :to="streamer.url"
    target="_blank"
    rel="noopener noreferrer"
    :aria-label="linkLabel"
    class="min-w-0 gap-3"
  >
    <span class="min-w-0 flex-1 truncate text-sm text-default group-hover:text-highlighted">
      {{ streamer.displayName }}
    </span>
    <span class="shrink-0 text-xs text-muted tabular-nums">
      {{ viewerFormatter.format(streamer.viewerCount) }}
    </span>
  </HubListItem>
</template>
