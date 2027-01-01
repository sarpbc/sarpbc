<script lang="ts" setup>
interface Props {
  playerName: string;
  img?: string | null;
  size: "avatar" | "list" | "sm" | "row" | "lg";
  priority?: boolean;
}

const SIZES = {
  avatar: {
    box: "size-16 shrink-0",
    height: 64,
    radius: "rounded-surface",
    sizes: "64px",
    width: 64,
  },
  lg: {
    box: "aspect-3/2 w-full min-w-0",
    height: 128,
    radius: "rounded-surface-inset",
    sizes: "(max-width: 639px) 30vw, 192px",
    width: 192,
  },
  list: {
    box: "size-7 shrink-0",
    height: 28,
    radius: "rounded-control",
    sizes: "28px",
    width: 28,
  },
  row: {
    box: "h-full w-16 shrink-0 lg:w-28",
    height: 72,
    radius: "rounded-control",
    sizes: "(max-width: 1023px) 64px, 112px",
    width: 112,
  },
  sm: {
    box: "h-12 w-16 shrink-0",
    height: 48,
    radius: "rounded-control",
    sizes: "64px",
    width: 64,
  },
};

const { playerName, img = null, size, priority = false } = defineProps<Props>();

const spec = computed(() => SIZES[size]);
const failed = ref(false);

watch(
  () => img,
  () => {
    failed.value = false;
  },
);
</script>

<template>
  <div :class="[spec.box, 'flex items-center justify-center overflow-hidden']">
    <NuxtImg
      v-if="img && !failed"
      :src="img"
      :alt="playerName"
      :width="spec.width"
      :height="spec.height"
      :sizes="spec.sizes"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : undefined"
      :class="[spec.radius, 'h-full w-full object-cover']"
      @error="failed = true"
    />
    <div v-else :class="[spec.box, spec.radius, 'overflow-hidden bg-muted']">
      <svg
        viewBox="0 0 24 24"
        preserveAspectRatio="xMidYMax meet"
        aria-hidden="true"
        fill="var(--ui-bg-accented)"
        class="size-full"
      >
        <circle cx="12" cy="9.5" r="4.5" />
        <path d="M3 24c0-5 4-8.5 9-8.5s9 3.5 9 8.5Z" />
      </svg>
    </div>
  </div>
</template>
