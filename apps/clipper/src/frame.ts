import type { ExportFormat } from "./api.ts";

interface Size {
  height: number;
  width: number;
}

export const OUTPUT_SIZES: Record<ExportFormat, Size> = {
  landscape: { height: 1080, width: 1920 },
  verticalCrop: { height: 1920, width: 1080 },
  verticalFit: { height: 1920, width: 1080 },
};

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
