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
          class="size-4/5 min-h-4 min-w-4 text-muted"
        >
          <path
            d="M12.01 22c-.07 0-.15-.01-.22-.03C11.43 21.86 3 19.24 3 12V5.85c0-.39.29-.71.68-.75c.04 0 3.65-.38 7.93-2.99c.24-.15.54-.15.78 0c4.28 2.62 7.89 2.99 7.93 2.99c.38.04.68.36.68.75V12c0 7.24-8.42 9.86-8.78 9.97A.8.8 0 0 1 12 22z"
            fill="currentColor"
          />
          <text
            x="12"
            y="11.75"
            text-anchor="middle"
            dominant-baseline="central"
            class="fill-(--sb-bg)"
            font-size="9.5"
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
