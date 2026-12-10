<script lang="ts" setup>
const style = useHeatmapStyle();

const PALETTES = (["brand", "football", "heat"] satisfies HeatmapPalette[]).map((palette) => ({
  label: palette,
  value: palette,
}));

const FIELDS = [
  { key: "smoothing", label: "Smoothing (cells)", max: 4, min: 0, step: 0.25 },
  { key: "blur", label: "Blur", max: 2, min: 0, step: 0.05 },
  { key: "noiseFloor", label: "Noise floor", max: 0.9, min: 0, step: 0.05 },
  { key: "peakQuantile", label: "Peak quantile", max: 1, min: 0.5, step: 0.01 },
  { key: "gamma", label: "Gamma", max: 3, min: 0.2, step: 0.1 },
  { key: "minOpacity", label: "Min opacity", max: 1, min: 0, step: 0.05 },
  { key: "maxOpacity", label: "Max opacity", max: 1, min: 0, step: 0.05 },
] as const;

const copied = ref(false);

const copy = async () => {
  await navigator.clipboard.writeText(JSON.stringify(style.value, null, 2));
  copied.value = true;
};

const reset = () => {
  style.value = { ...DEFAULT_HEATMAP_STYLE };
  copied.value = false;
};
</script>

<template>
  <div class="flex flex-col gap-3 rounded-md border border-dashed border-default p-3 text-xs">
    <p class="font-semibold text-highlighted">Heatmap tuner (dev only)</p>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <SFormField label="Palette">
        <SSelect v-model="style.palette" :items="PALETTES" />
      </SFormField>
      <SFormField v-for="field in FIELDS" :key="field.key" :label="field.label">
        <SInputNumber
          v-model="style[field.key]"
          :min="field.min"
          :max="field.max"
          :step="field.step"
          :grouping="false"
        />
      </SFormField>
    </div>
    <div class="flex gap-2">
      <SButton :label="copied ? 'Copied' : 'Copy settings'" size="sm" @click="copy" />
      <SButton label="Reset" size="sm" @click="reset" />
    </div>
  </div>
</template>
