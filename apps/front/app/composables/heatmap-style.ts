/** The heatmap style shared by every heatmap on the page. */
export const useHeatmapStyle = () =>
  useState<HeatmapStyle>("heatmap-style", () => ({ ...DEFAULT_HEATMAP_STYLE }));
