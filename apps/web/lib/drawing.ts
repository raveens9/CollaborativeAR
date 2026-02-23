import type { CanvasStroke } from "@ar/shared";

export const drawStroke = (ctx: CanvasRenderingContext2D, stroke: CanvasStroke): void => {
  if (!stroke.points.length) {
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

export const drawStrokeList = (ctx: CanvasRenderingContext2D, strokes: CanvasStroke[]): void => {
  for (const stroke of strokes) {
    drawStroke(ctx, stroke);
  }
};
