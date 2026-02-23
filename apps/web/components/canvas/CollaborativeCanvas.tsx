"use client";

import type {
  CanvasStroke,
  CanvasStrokeEventPayload,
  ClientToServerEvents,
  Point,
  ServerToClientEvents,
  StudentCanvasSnapshot
} from "@ar/shared";
import { useCallback, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { drawStrokeList } from "../../lib/drawing";
import { createUuid } from "../../lib/uuid";

interface CollaborativeCanvasProps {
  socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  studentId: string;
  authorId: string;
  canDraw: boolean;
  brushColor: string;
  brushSize: number;
  className?: string;
  onSocketError?: (message: string) => void;
}

const toStrokeMap = (strokes: CanvasStroke[]): Record<string, CanvasStroke> => {
  return strokes.reduce<Record<string, CanvasStroke>>((accumulator, stroke) => {
    accumulator[stroke.strokeId] = stroke;
    return accumulator;
  }, {});
};

export const CollaborativeCanvas = ({
  socket,
  studentId,
  authorId,
  canDraw,
  brushColor,
  brushSize,
  className,
  onSocketError
}: CollaborativeCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const committedStrokesRef = useRef<Record<string, CanvasStroke>>({});
  const inProgressStrokesRef = useRef<Record<string, CanvasStroke>>({});
  const activeStrokeIdRef = useRef<string | null>(null);
  const lastEmitTimeRef = useRef<number>(0);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width * dpr));
    const height = Math.max(1, Math.floor(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, rect.width, rect.height);

    const committed = Object.values(committedStrokesRef.current);
    const inProgress = Object.values(inProgressStrokesRef.current);
    drawStrokeList(context, [...committed, ...inProgress]);
  }, []);

  const applySnapshot = useCallback(
    (snapshot: StudentCanvasSnapshot) => {
      committedStrokesRef.current = toStrokeMap(snapshot.committedStrokes);
      inProgressStrokesRef.current = toStrokeMap(snapshot.inProgressStrokes);
      redraw();
    },
    [redraw]
  );

  const emitStroke = useCallback(
    (payload: CanvasStrokeEventPayload) => {
      socket.emit("canvas:stroke", payload, (ack) => {
        if (!ack?.ok) {
          onSocketError?.(ack?.error ?? "Failed to sync stroke.");
        }
      });
    },
    [onSocketError, socket]
  );

  const pointFromEvent = useCallback((event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }

    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (!canDraw || event.button !== 0) {
        return;
      }

      event.preventDefault();
      const strokeId = createUuid();
      const stroke: CanvasStroke = {
        strokeId,
        authorId,
        color: brushColor,
        size: brushSize,
        points: [pointFromEvent(event)],
        createdAt: Date.now()
      };

      event.currentTarget.setPointerCapture(event.pointerId);
      activeStrokeIdRef.current = strokeId;
      inProgressStrokesRef.current[strokeId] = stroke;
      emitStroke({ studentId, phase: "start", stroke });
      redraw();
    },
    [authorId, brushColor, brushSize, canDraw, emitStroke, pointFromEvent, redraw, studentId]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const activeStrokeId = activeStrokeIdRef.current;
      if (!activeStrokeId) {
        return;
      }

      const currentStroke = inProgressStrokesRef.current[activeStrokeId];
      if (!currentStroke) {
        return;
      }

      const nextStroke: CanvasStroke = {
        ...currentStroke,
        points: [...currentStroke.points, pointFromEvent(event)]
      };
      inProgressStrokesRef.current[activeStrokeId] = nextStroke;

      const now = performance.now();
      if (now - lastEmitTimeRef.current > 32) {
        emitStroke({ studentId, phase: "update", stroke: nextStroke });
        lastEmitTimeRef.current = now;
      }
      redraw();
    },
    [emitStroke, pointFromEvent, redraw, studentId]
  );

  const finishStroke = useCallback(() => {
    const activeStrokeId = activeStrokeIdRef.current;
    if (!activeStrokeId) {
      return;
    }

    const currentStroke = inProgressStrokesRef.current[activeStrokeId];
    if (!currentStroke) {
      activeStrokeIdRef.current = null;
      return;
    }

    delete inProgressStrokesRef.current[activeStrokeId];
    committedStrokesRef.current[activeStrokeId] = currentStroke;
    emitStroke({
      studentId,
      phase: "end",
      stroke: currentStroke
    });

    activeStrokeIdRef.current = null;
    redraw();
  }, [emitStroke, redraw, studentId]);

  useEffect(() => {
    const onCanvasSync: ServerToClientEvents["canvas:sync"] = (payload) => {
      if (payload.snapshot.studentId !== studentId) {
        return;
      }
      applySnapshot(payload.snapshot);
    };

    const onCanvasStroke: ServerToClientEvents["canvas:stroke"] = (payload) => {
      if (payload.studentId !== studentId) {
        return;
      }

      if (payload.phase === "start" || payload.phase === "update") {
        inProgressStrokesRef.current[payload.stroke.strokeId] = payload.stroke;
      }

      if (payload.phase === "end") {
        delete inProgressStrokesRef.current[payload.stroke.strokeId];
        committedStrokesRef.current[payload.stroke.strokeId] = payload.stroke;
      }

      redraw();
    };

    const onCanvasCleared: ServerToClientEvents["canvas:cleared"] = (payload) => {
      if (payload.studentId !== studentId) {
        return;
      }

      inProgressStrokesRef.current = {};
      committedStrokesRef.current = {};
      redraw();
    };

    socket.on("canvas:sync", onCanvasSync);
    socket.on("canvas:stroke", onCanvasStroke);
    socket.on("canvas:cleared", onCanvasCleared);
    return () => {
      socket.off("canvas:sync", onCanvasSync);
      socket.off("canvas:stroke", onCanvasStroke);
      socket.off("canvas:cleared", onCanvasCleared);
    };
  }, [applySnapshot, redraw, socket, studentId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const observer = new ResizeObserver(() => redraw());
    observer.observe(container);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  return (
    <div ref={containerRef} className={className ?? "h-full w-full"}>
      <canvas
        ref={canvasRef}
        className={`h-full w-full touch-none rounded-2xl border border-indigo-200 bg-white ${canDraw ? "cursor-crosshair" : "cursor-not-allowed"}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />
    </div>
  );
};
