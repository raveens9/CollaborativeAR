"use client";

import type { ArReadyPayload, ClientToServerEvents, ServerToClientEvents } from "@ar/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import { CollaborativeCanvas } from "../../components/canvas/CollaborativeCanvas";
import { ConnectionBadge } from "../../components/shared/ConnectionBadge";
import { buildArRouteUrl, normalizeArPayloadUrls } from "../../lib/ar-handoff";
import { getSocketClient } from "../../lib/socket-client";
import { createUuid } from "../../lib/uuid";

const BRUSH_COLORS = ["#2d4cb0", "#ff7d54", "#43b8a8", "#ef476f", "#1f2937"];

const makeRandomStudentId = (): string => `Kid-${Math.floor(100 + Math.random() * 900)}`;

export const StudentWorkspace = () => {
  const searchParams = useSearchParams();
  const queryStudentId = searchParams.get("studentId");
  const participantId = useMemo(() => createUuid(), []);
  const [socket] = useState<Socket<ServerToClientEvents, ClientToServerEvents>>(() => getSocketClient());
  const [studentId, setStudentId] = useState<string>("");
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const [pendingArPayload, setPendingArPayload] = useState<ArReadyPayload | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem("ar_student_id");
    const nextId = queryStudentId?.trim() || stored || makeRandomStudentId();
    setStudentId(nextId);
    window.localStorage.setItem("ar_student_id", nextId);
  }, [queryStudentId]);

  const joinAsStudent = useCallback(() => {
    if (!studentId) {
      return;
    }

    socket.emit(
      "session:join",
      {
        role: "student",
        participantId,
        studentId
      },
      (ack) => {
        if (!ack?.ok) {
          setErrorMessage(ack?.error ?? "Failed to join student session.");
        }
      }
    );
  }, [participantId, socket, studentId]);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      setReconnecting(false);
      setErrorMessage("");
      joinAsStudent();
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onReconnectAttempt = () => {
      setReconnecting(true);
    };

    const onConnectError = (error: Error) => {
      setConnected(false);
      setErrorMessage(`Realtime connection failed: ${error.message}`);
    };

    const onSystemError: ServerToClientEvents["system:error"] = (payload) => {
      setErrorMessage(payload.message);
    };

    const onArReady: ServerToClientEvents["ar:ready"] = (payload) => {
      if (!studentId || payload.studentId !== studentId) {
        return;
      }
      const currentHost = window.location.hostname;
      setPendingArPayload(normalizeArPayloadUrls(payload, currentHost, window.location.protocol));
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.on("connect_error", onConnectError);
    socket.on("system:error", onSystemError);
    socket.on("ar:ready", onArReady);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.off("connect_error", onConnectError);
      socket.off("system:error", onSystemError);
      socket.off("ar:ready", onArReady);
      socket.disconnect();
    };
  }, [joinAsStudent, socket, studentId]);

  useEffect(() => {
    if (connected) {
      joinAsStudent();
    }
  }, [connected, joinAsStudent]);

  const clearCanvas = () => {
    if (!studentId) {
      return;
    }

    socket.emit("canvas:clear", { studentId }, (ack) => {
      if (!ack?.ok) {
        setErrorMessage(ack?.error ?? "Failed to clear canvas.");
      }
    });
  };

  return (
    <main className="flex min-h-screen w-full flex-col bg-paper p-4 md:p-6">
      <header className="mb-4 rounded-2xl border border-indigo-100 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-ink">Student Canvas</h1>
            <p className="text-sm text-indigo-600">Student ID: {studentId || "Loading..."}</p>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionBadge connected={connected} reconnecting={reconnecting} />
            <Link href="/" className="rounded-lg border border-indigo-200 px-3 py-1.5 text-sm text-indigo-700">
              Home
            </Link>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2">
            {BRUSH_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setBrushColor(color)}
                className={`h-6 w-6 rounded-full border ${brushColor === color ? "border-indigo-900" : "border-white"}`}
                style={{ backgroundColor: color }}
                aria-label={`Use color ${color}`}
              />
            ))}
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-700">
            Brush
            <input
              type="range"
              min={2}
              max={24}
              value={brushSize}
              onChange={(event) => setBrushSize(Number(event.target.value))}
            />
            <span>{brushSize}px</span>
          </label>

          <button
            type="button"
            onClick={clearCanvas}
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700"
          >
            Clear Canvas
          </button>
        </div>

        {errorMessage ? <p className="mt-3 text-sm font-medium text-rose-700">{errorMessage}</p> : null}
        {pendingArPayload ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-calm/40 bg-calm/10 px-3 py-2">
            <p className="text-sm font-semibold text-calm">
              New AR model ready: {pendingArPayload.predictedLabel}
            </p>
            <Link
              href={buildArRouteUrl(pendingArPayload)}
              className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent"
            >
              View in AR
            </Link>
            <button
              type="button"
              onClick={() => setPendingArPayload(null)}
              className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </header>

      <section className="flex min-h-[70vh] flex-1">
        <CollaborativeCanvas
          socket={socket}
          studentId={studentId}
          authorId={participantId}
          canDraw={connected}
          brushColor={brushColor}
          brushSize={brushSize}
          onSocketError={setErrorMessage}
        />
      </section>
    </main>
  );
};
