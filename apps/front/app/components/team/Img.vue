<script lang="ts" setup>
import { resolveThemedLogoUrl } from "@sarpbc/utils";
import type { ThemedLogo } from "@sarpbc/utils";
import { shortTeamName } from "~/utils/short-team-name";

interface Props {
  teamName?: string | null;
  logo?: ThemedLogo | null;
  size?: "xs" | "list" | "sm" | "md" | "lg" | "xl";
  priority?: boolean;
  decorative?: boolean;
}

const SIZES = {
  lg: {
    box: "size-24",
    height: 96,
    sizes: "96px",
    width: 96,
  },
  list: {
    box: "size-7",
    height: 28,
    sizes: "28px",
    width: 28,
  },
  md: {
    box: "size-16",
    height: 64,
    sizes: "64px",
    width: 64,
  },
  sm: {
    box: "size-10",
    height: 40,
    sizes: "40px",
    width: 40,
  },
  xl: {
    box: "size-24 sm:h-auto sm:min-h-0 sm:w-32 md:w-40 sm:self-stretch",
    height: 160,
    sizes: "(max-width: 640px) 96px, (max-width: 768px) 128px, 160px",
    width: 160,
  },
  xs: {
    box: "size-4",
    height: 16,
    sizes: "16px",
    width: 16,
  },
};

const {
  teamName = null,
  logo = null,
  size = "md",
  priority = false,
  decorative = false,
} = defineProps<Props>();

const { t } = useI18n();

const alt = computed(() =>
  decorative || !teamName ? "" : t("components.entity.teamLogo", { team: teamName }),
);

// WARNING: the server cannot know the theme stored in the browser and hydration does not patch src, so let CSS pick the variant.
const variants = computed(() => {
  const light = resolveThemedLogoUrl(logo, "light");
  const dark = resolveThemedLogoUrl(logo, "dark");

  return light === dark
    ? [{ fallbackClass: "flex", imgClass: "", src: light }]
    : [
        { fallbackClass: "flex dark:hidden", imgClass: "dark:hidden", src: light },
        { fallbackClass: "hidden dark:flex", imgClass: "hidden dark:block", src: dark },
      ];
});

const spec = computed(() => SIZES[size]);

const initial = computed(() =>
  teamName ? ([...shortTeamName(teamName.trim())][0]?.toLocaleUpperCase() ?? "") : "",
);

const failedSrcs = ref(new Set<string>());
</script>

<template>
  <div :class="[spec.box, 'flex shrink-0 items-center justify-center']">
    <template v-for="{ src, imgClass, fallbackClass } in variants" :key="fallbackClass">
      <NuxtImg
        v-if="src && !failedSrcs.has(src)"
        :src="src"
        :alt="alt"
        :width="spec.width"
        :height="spec.height"
        :sizes="spec.sizes"
        :loading="priority ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : undefined"
        :class="[imgClass, 'size-full object-contain']"
        @error="failedSrcs.add(src)"
      />
      <div v-else :class="[spec.box, fallbackClass, 'items-center justify-center']">
        <svg
          v-if="teamName"
          viewBox="0 0 24 24"
          :role="alt ? 'img' : undefined"
          :aria-label="alt || undefined"
          :aria-hidden="alt ? undefined : 'true'"
          class="size-full text-muted"
        >
          <path
            d="M12 2.75c2.2 1.7 4.6 2.6 7.25 2.6v5.9c0 5-3.1 8.6-7.25 10.1-4.15-1.5-7.25-5.1-7.25-10.1v-5.9c2.65 0 5.05-.9 7.25-2.6Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <text
            x="12"
            y="12.25"
            text-anchor="middle"
            dominant-baseline="central"
            fill="currentColor"
            font-size="8.5"
            font-weight="600"
          >
            {{ initial }}
          </text>
        </svg>
        <Icon
          v-else
          name="i-fluent-shield-question-24-regular"
          aria-hidden="true"
          class="size-full text-dimmed"
        />
      </div>
    </template>
  </div>
</template>
