<script lang="ts" setup>
import type { LiveStreamer } from "@sarpbc/types";

const { streamer, compact = false } = defineProps<{
  streamer: LiveStreamer;
  compact?: boolean;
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
    :size="compact ? 'compact' : 'default'"
    class="min-w-0 gap-3"
  >
    <span
      class="min-w-0 flex-1 truncate text-default group-hover:text-highlighted"
      :class="compact ? 'text-xs' : 'text-sm'"
    >
      {{ streamer.displayName }}
    </span>
    <span class="relative flex shrink-0 items-center text-xs text-muted tabular-nums">
      <span
        class="transition-opacity duration-fast group-hover:opacity-0 group-focus-visible:opacity-0 motion-reduce:transition-none"
      >
        {{ viewerFormatter.format(streamer.viewerCount) }}
      </span>
      <Icon
        name="i-fluent-arrow-up-right-24-regular"
        class="absolute right-0 size-4 -translate-x-1 translate-y-1 text-highlighted opacity-0 transition duration-fast ease-out group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </span>
  </HubListItem>
</template>
