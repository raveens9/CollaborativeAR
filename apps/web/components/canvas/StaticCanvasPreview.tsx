"use client";

import type { StudentCanvasSnapshot } from "@ar/shared";
import { useEffect, useRef } from "react";
import { drawStrokeList } from "../../lib/drawing";

interface StaticCanvasPreviewProps {
  snapshot: StudentCanvasSnapshot;
}

export const StaticCanvasPreview = ({ snapshot }: StaticCanvasPreviewProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const width = 320;
    const height = 220;
    canvas.width = width;
    canvas.height = height;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);

    drawStrokeList(context, [...snapshot.committedStrokes, ...snapshot.inProgressStrokes]);
  }, [snapshot]);

  return <canvas ref={canvasRef} className="h-[160px] w-full rounded-xl border border-indigo-200 bg-white" />;
};
