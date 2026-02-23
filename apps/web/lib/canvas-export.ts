import type { CanvasStroke, Point, StudentCanvasSnapshot } from "@ar/shared";

const PADDING = 24;

const computeBounds = (strokes: CanvasStroke[]): { minX: number; minY: number; maxX: number; maxY: number } => {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const stroke of strokes) {
    for (const point of stroke.points) {
      if (point.x < minX) minX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.x > maxX) maxX = point.x;
      if (point.y > maxY) maxY = point.y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  }

  return { minX, minY, maxX, maxY };
};

const transformPoint = (
  point: Point,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  width: number,
  height: number
): Point => {
  const sourceWidth = Math.max(1, bounds.maxX - bounds.minX);
  const sourceHeight = Math.max(1, bounds.maxY - bounds.minY);
  const targetWidth = width - PADDING * 2;
  const targetHeight = height - PADDING * 2;
  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);

  const normalizedX = point.x - bounds.minX;
  const normalizedY = point.y - bounds.minY;

  return {
    x: PADDING + normalizedX * scale,
    y: PADDING + normalizedY * scale
  };
};

const drawStroke = (ctx: CanvasRenderingContext2D, stroke: CanvasStroke): void => {
  if (stroke.points.length === 0) {
    return;
  }

  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let index = 1; index < stroke.points.length; index += 1) {
    const point = stroke.points[index];
    ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
};

export const snapshotToDataUrl = (
  snapshot: StudentCanvasSnapshot,
  width = 1024,
  height = 768,
  transparentBackground = false
): string => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas export failed: 2D context unavailable.");
  }

  if (!transparentBackground) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  const allStrokes = [...snapshot.committedStrokes, ...snapshot.inProgressStrokes];
  const bounds = computeBounds(allStrokes);
  const transformed = allStrokes.map<CanvasStroke>((stroke) => ({
    ...stroke,
    points: stroke.points.map((point) => transformPoint(point, bounds, width, height))
  }));

  for (const stroke of transformed) {
    drawStroke(ctx, stroke);
  }

  return canvas.toDataURL("image/png");
};
