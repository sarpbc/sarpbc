import type { ExportFormat } from "./api.ts";

export interface Banner {
  details: readonly string[];
  label: string;
  player: string;
  score: string;
}

export interface OverlayContent {
  banner: Banner | null;
  watermark: boolean;
}

interface Size {
  height: number;
  width: number;
}

interface BannerLayout {
  detailGap: number;
  detailSize: number;
  detailY: number;
  labelSize: number;
  labelY: number;
  playerSize: number;
  playerY: number;
  scoreSize: number;
  scoreY: number | null;
}

interface Layout {
  banner: BannerLayout;
  margin: number;
  watermarkSize: number;
  watermarkY: number;
}

export const OUTPUT_SIZES: Record<ExportFormat, Size> = {
  landscape: { height: 1080, width: 1920 },
  verticalCrop: { height: 1920, width: 1080 },
  verticalFit: { height: 1920, width: 1080 },
};

// WARNING: the vertical positions stay clear of the top bar, caption and action column that short-video apps draw over the frame.
const LAYOUTS: Record<ExportFormat, Layout> = {
  landscape: {
    banner: {
      detailGap: 28,
      detailSize: 30,
      detailY: 968,
      labelSize: 26,
      labelY: 860,
      playerSize: 60,
      playerY: 924,
      scoreSize: 0,
      scoreY: null,
    },
    margin: 56,
    watermarkSize: 30,
    watermarkY: 1034,
  },
  verticalCrop: {
    banner: {
      detailGap: 32,
      detailSize: 36,
      detailY: 1500,
      labelSize: 32,
      labelY: 1356,
      playerSize: 76,
      playerY: 1440,
      scoreSize: 0,
      scoreY: null,
    },
    margin: 72,
    watermarkSize: 36,
    watermarkY: 236,
  },
  verticalFit: {
    banner: {
      detailGap: 36,
      detailSize: 42,
      detailY: 596,
      labelSize: 38,
      labelY: 404,
      playerSize: 104,
      playerY: 516,
      scoreSize: 46,
      scoreY: 1356,
    },
    margin: 72,
    watermarkSize: 42,
    watermarkY: 1452,
  },
};

const FONT_FAMILY = '"Geist Variable", ui-sans-serif, system-ui, sans-serif';
const ACCENT = "#2b7fff";
const TEXT = "#ffffff";
const TEXT_SOFT = "rgb(255 255 255 / 76%)";
const SHADOW = "rgb(0 0 0 / 55%)";
const WATERMARK = "sarpbc.org";

const font = (size: number) => `600 ${size}px ${FONT_FAMILY}`;

let logo: Promise<HTMLImageElement> | null = null;

const decodeLogo = async () => {
  const image = new Image();

  image.src = "/sarpbc.svg";
  await image.decode();

  return image;
};

const loadLogo = async () => {
  logo ??= decodeLogo();

  return await logo;
};

const drawBanner = (
  context: CanvasRenderingContext2D,
  banner: Banner,
  layout: Layout,
  width: number,
) => {
  const { banner: at, margin } = layout;
  const available = width - margin * 2;

  context.font = font(at.labelSize);
  context.fillStyle = ACCENT;
  context.letterSpacing = `${at.labelSize * 0.08}px`;
  context.fillText(banner.label.toLocaleUpperCase(), margin, at.labelY);
  context.letterSpacing = "0px";

  context.font = font(at.playerSize);
  context.fillStyle = TEXT;
  context.fillText(banner.player, margin, at.playerY, available);

  context.font = font(at.detailSize);
  context.fillStyle = TEXT_SOFT;

  let x = margin;

  for (const detail of banner.details) {
    context.fillText(detail, x, at.detailY);
    x += context.measureText(detail).width + at.detailGap;
  }

  if (at.scoreY !== null) {
    context.font = font(at.scoreSize);
    context.fillStyle = TEXT;
    context.fillText(banner.score, margin, at.scoreY, available);
  }
};

const drawWatermark = (
  context: CanvasRenderingContext2D,
  layout: Layout,
  mark: HTMLImageElement,
) => {
  const size = layout.watermarkSize;
  const markSize = size * 1.1;

  context.drawImage(mark, layout.margin, layout.watermarkY - markSize * 0.86, markSize, markSize);
  context.font = font(size);
  context.fillStyle = TEXT;
  context.fillText(WATERMARK, layout.margin + markSize + size * 0.35, layout.watermarkY);
};

/** Draws the banner and watermark of an export on a transparent canvas of the output size. */
export const renderOverlay = async (format: ExportFormat, content: OverlayContent) => {
  const size = OUTPUT_SIZES[format];
  const canvas = document.createElement("canvas");

  canvas.width = size.width;
  canvas.height = size.height;

  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("This computer cannot draw the export overlay");
  }

  const [mark] = await Promise.all([loadLogo(), document.fonts.load(font(64))]);
  const layout = LAYOUTS[format];

  context.shadowColor = SHADOW;
  context.shadowBlur = 16;
  context.shadowOffsetY = 2;

  if (content.banner !== null) {
    drawBanner(context, content.banner, layout, size.width);
  }

  if (content.watermark) {
    drawWatermark(context, layout, mark);
  }

  return canvas;
};

/** The overlay as the base64 PNG the exporter expects. */
export const overlayToBase64 = (overlay: HTMLCanvasElement) =>
  overlay.toDataURL("image/png").replace(/^data:image\/png;base64,/u, "");

const cover = (source: Size, target: Size) =>
  Math.max(target.width / source.width, target.height / source.height);

const contain = (source: Size, target: Size) =>
  Math.min(target.width / source.width, target.height / source.height);

const drawScaled = (
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  target: Size,
  scale: number,
) => {
  const width = video.videoWidth * scale;
  const height = video.videoHeight * scale;

  context.drawImage(video, (target.width - width) / 2, (target.height - height) / 2, width, height);
};

/** Draws one video frame laid out as the export will lay it out. */
export const drawFrame = (
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  format: ExportFormat,
) => {
  const target = { height: context.canvas.height, width: context.canvas.width };
  const source = { height: video.videoHeight, width: video.videoWidth };

  if (source.width === 0) {
    return;
  }

  context.fillStyle = "#000000";
  context.fillRect(0, 0, target.width, target.height);

  if (format === "verticalCrop") {
    drawScaled(context, video, target, cover(source, target));

    return;
  }

  if (format === "verticalFit") {
    context.filter = `blur(${target.width / 36}px) brightness(0.8)`;
    drawScaled(context, video, target, cover(source, target) * 1.1);
    context.filter = "none";
  }

  drawScaled(context, video, target, contain(source, target));
};
