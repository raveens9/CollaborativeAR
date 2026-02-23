"use client";

import type {
  ArReadyPayload,
  ClientToServerEvents,
  ServerToClientEvents,
  StudentCanvasSnapshot
} from "@ar/shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import { CollaborativeCanvas } from "../../components/canvas/CollaborativeCanvas";
import { StaticCanvasPreview } from "../../components/canvas/StaticCanvasPreview";
import { ConnectionBadge } from "../../components/shared/ConnectionBadge";
import { snapshotToDataUrl } from "../../lib/canvas-export";
import { approveGenerateAr, removeBackground, type ApproveGenerateResponse } from "../../lib/ml-api-client";
import { buildArRouteUrl, normalizeArPayloadUrls } from "../../lib/ar-handoff";
import { getSocketClient } from "../../lib/socket-client";
import { createUuid } from "../../lib/uuid";

const BRUSH_COLORS = ["#2d4cb0", "#ff7d54", "#43b8a8", "#ef476f", "#1f2937"];

export const TeacherWorkspace = () => {
  const participantId = useMemo(() => createUuid(), []);
  const [socket] = useState<Socket<ServerToClientEvents, ClientToServerEvents>>(() => getSocketClient());
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [students, setStudents] = useState<StudentCanvasSnapshot[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const [mlBusyAction, setMlBusyAction] = useState<"remove" | "approve" | null>(null);
  const [mlError, setMlError] = useState<string>("");
  const [removedImageBase64, setRemovedImageBase64] = useState<string>("");
  const [removedPixelCount, setRemovedPixelCount] = useState<number | null>(null);
  const [approvalResult, setApprovalResult] = useState<ApproveGenerateResponse | null>(null);
  const [arPublishStatus, setArPublishStatus] = useState<string>("");

  const selectedStudent = students.find((student) => student.studentId === selectedStudentId);
  const arReadyPayload: ArReadyPayload | null = approvalResult
    ? normalizeArPayloadUrls(
        {
          studentId: approvalResult.student_id,
          manifestUrl: approvalResult.manifest_url,
          modelAssetUrl: approvalResult.model_asset_url,
          textureAssetUrl: approvalResult.texture_asset_url,
          predictedLabel: approvalResult.predicted_label,
          idleAnimationName: approvalResult.idle_animation_name,
          inferenceId: approvalResult.inference_id
        },
        typeof window !== "undefined" ? window.location.hostname : "localhost",
        typeof window !== "undefined" ? window.location.protocol : "https:"
      )
    : null;
  const arLaunchUrl = arReadyPayload ? buildArRouteUrl(arReadyPayload) : "";

  const joinAsTeacher = useCallback(() => {
    socket.emit(
      "session:join",
      {
        role: "teacher",
        participantId
      },
      (ack) => {
        if (!ack?.ok) {
          setErrorMessage(ack?.error ?? "Failed to join teacher session.");
        }
      }
    );
  }, [participantId, socket]);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      setReconnecting(false);
      setErrorMessage("");
      joinAsTeacher();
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

    const onDashboardSnapshot: ServerToClientEvents["dashboard:snapshot"] = (payload) => {
      setStudents(payload.students);
    };

    const onSystemError: ServerToClientEvents["system:error"] = (payload) => {
      setErrorMessage(payload.message);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.on("connect_error", onConnectError);
    socket.on("dashboard:snapshot", onDashboardSnapshot);
    socket.on("system:error", onSystemError);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.off("connect_error", onConnectError);
      socket.off("dashboard:snapshot", onDashboardSnapshot);
      socket.off("system:error", onSystemError);
      socket.disconnect();
    };
  }, [joinAsTeacher, socket]);

  useEffect(() => {
    if (connected) {
      joinAsTeacher();
    }
  }, [connected, joinAsTeacher]);

  useEffect(() => {
    if (selectedStudentId) {
      return;
    }

    if (students.length > 0) {
      setSelectedStudentId(students[0].studentId);
    }
  }, [selectedStudentId, students]);

  useEffect(() => {
    if (!selectedStudentId || !connected) {
      return;
    }

    socket.emit("teacher:watch-canvas", { studentId: selectedStudentId }, (ack) => {
      if (!ack?.ok) {
        setErrorMessage(ack?.error ?? "Failed to watch selected canvas.");
      }
    });
  }, [connected, selectedStudentId, socket]);

  useEffect(() => {
    setMlError("");
    setRemovedImageBase64("");
    setRemovedPixelCount(null);
    setApprovalResult(null);
    setArPublishStatus("");
  }, [selectedStudentId]);

  const clearSelectedCanvas = () => {
    if (!selectedStudentId) {
      return;
    }

    socket.emit("canvas:clear", { studentId: selectedStudentId }, (ack) => {
      if (!ack?.ok) {
        setErrorMessage(ack?.error ?? "Failed to clear selected canvas.");
      }
    });
  };

  const generateSelectedSnapshotDataUrl = useCallback((): string => {
    if (!selectedStudent) {
      throw new Error("Select a student canvas before running ML actions.");
    }
    return snapshotToDataUrl(selectedStudent, 1024, 768, false);
  }, [selectedStudent]);

  const handleRemoveBackground = useCallback(async () => {
    if (!selectedStudent) {
      return;
    }

    setMlBusyAction("remove");
    setMlError("");

    try {
      const sourceImage = generateSelectedSnapshotDataUrl();
      const response = await removeBackground({
        image_base64: sourceImage,
        white_threshold: 245
      });
      setRemovedImageBase64(response.processed_image_base64);
      setRemovedPixelCount(response.removed_pixel_count);
    } catch (error) {
      setMlError(error instanceof Error ? error.message : "Background removal failed.");
    } finally {
      setMlBusyAction(null);
    }
  }, [generateSelectedSnapshotDataUrl, selectedStudent]);

  const handleApproveAndGenerateAr = useCallback(async () => {
    if (!selectedStudent) {
      return;
    }

    setMlBusyAction("approve");
    setMlError("");
    try {
      const sourceImage = removedImageBase64 || generateSelectedSnapshotDataUrl();
      const response = await approveGenerateAr({
        image_base64: sourceImage,
        student_id: selectedStudent.studentId,
        candidate_labels: ["Letter_A", "Letter_B", "Letter_C"],
        white_threshold: 245,
        texture_size: 1024
      });
      setApprovalResult(response);
      setRemovedImageBase64(response.isolated_image_base64);

      const currentHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
      const payload = normalizeArPayloadUrls(
        {
          studentId: response.student_id,
          manifestUrl: response.manifest_url,
          modelAssetUrl: response.model_asset_url,
          textureAssetUrl: response.texture_asset_url,
          predictedLabel: response.predicted_label,
          idleAnimationName: response.idle_animation_name,
          inferenceId: response.inference_id
        },
        currentHost,
        typeof window !== "undefined" ? window.location.protocol : "https:"
      );

      socket.emit("ar:publish", payload, (ack) => {
        if (!ack?.ok) {
          setArPublishStatus("");
          setMlError(ack?.error ?? "Failed to notify student with AR payload.");
          return;
        }
        setArPublishStatus("AR content sent to student device.");
      });
    } catch (error) {
      setMlError(error instanceof Error ? error.message : "Approval flow failed.");
      setArPublishStatus("");
    } finally {
      setMlBusyAction(null);
    }
  }, [generateSelectedSnapshotDataUrl, removedImageBase64, selectedStudent, socket]);

  return (
    <main className="grid min-h-screen grid-cols-1 gap-4 bg-paper p-4 lg:grid-cols-[420px_1fr]">
      <aside className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-ink">Madam View</h1>
          <ConnectionBadge connected={connected} reconnecting={reconnecting} />
        </div>

        <div className="mt-2 flex items-center justify-between">
          <p className="text-sm text-indigo-600">Active Student Canvases: {students.length}</p>
          <Link href="/" className="rounded-lg border border-indigo-200 px-3 py-1.5 text-sm text-indigo-700">
            Home
          </Link>
        </div>

        {errorMessage ? <p className="mt-3 text-sm font-medium text-rose-700">{errorMessage}</p> : null}
        {mlError ? <p className="mt-2 text-sm font-medium text-rose-700">{mlError}</p> : null}
        {arPublishStatus ? <p className="mt-2 text-sm font-medium text-emerald-700">{arPublishStatus}</p> : null}

        <div className="mt-4 grid max-h-[72vh] grid-cols-1 gap-3 overflow-y-auto pr-1">
          {students.map((snapshot) => (
            <button
              key={snapshot.studentId}
              type="button"
              onClick={() => setSelectedStudentId(snapshot.studentId)}
              className={`rounded-2xl border p-3 text-left transition ${
                selectedStudentId === snapshot.studentId
                  ? "border-indigo-400 bg-indigo-50"
                  : "border-indigo-100 bg-white hover:border-indigo-200"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-ink">{snapshot.studentId}</p>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    snapshot.online ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {snapshot.online ? "Online" : "Offline"}
                </span>
              </div>
              <StaticCanvasPreview snapshot={snapshot} />
            </button>
          ))}
          {students.length === 0 ? (
            <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-600">
              Waiting for students to join.
            </div>
          ) : null}
        </div>
      </aside>

      <section className="flex min-h-[86vh] flex-col rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Collaborative Canvas</h2>
            <p className="text-sm text-indigo-600">
              {selectedStudent ? `Editing ${selectedStudent.studentId}` : "Select a student canvas from the left."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              onClick={clearSelectedCanvas}
              disabled={!selectedStudent}
              className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Clear Selected
            </button>

            <button
              type="button"
              onClick={handleRemoveBackground}
              disabled={!selectedStudent || mlBusyAction !== null}
              className="rounded-lg border border-calm/40 bg-calm/10 px-3 py-2 text-sm font-semibold text-calm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mlBusyAction === "remove" ? "Removing..." : "Remove Background"}
            </button>

            <button
              type="button"
              onClick={handleApproveAndGenerateAr}
              disabled={!selectedStudent || mlBusyAction !== null}
              className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mlBusyAction === "approve" ? "Approving..." : "Approve & Generate AR"}
            </button>
          </div>
        </div>

        <div className="min-h-[72vh] flex-1">
          {selectedStudent ? (
            <CollaborativeCanvas
              socket={socket}
              studentId={selectedStudent.studentId}
              authorId={participantId}
              canDraw={connected}
              brushColor={brushColor}
              brushSize={brushSize}
              onSocketError={setErrorMessage}
            />
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-indigo-200 bg-indigo-50 text-indigo-500">
              Select a student to start collaborative editing.
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3 md:grid-cols-2">
          <div className="rounded-xl border border-indigo-200 bg-white p-3">
            <p className="text-sm font-semibold text-ink">Isolated Drawing Preview</p>
            {removedImageBase64 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={removedImageBase64}
                alt="Background removed drawing"
                className="mt-2 h-44 w-full rounded-lg border border-indigo-200 object-contain"
              />
            ) : (
              <div className="mt-2 flex h-44 items-center justify-center rounded-lg border border-dashed border-indigo-200 text-sm text-indigo-500">
                Run "Remove Background" to preview the isolated drawing.
              </div>
            )}
            {removedPixelCount !== null ? (
              <p className="mt-2 text-xs text-indigo-600">Removed pixels: {removedPixelCount}</p>
            ) : null}
          </div>

          <div className="rounded-xl border border-indigo-200 bg-white p-3">
            <p className="text-sm font-semibold text-ink">Approval Result</p>
            {approvalResult ? (
              <div className="mt-2 space-y-2 text-sm text-indigo-700">
                <p>
                  <span className="font-semibold text-ink">Label:</span> {approvalResult.predicted_label}
                </p>
                <p>
                  <span className="font-semibold text-ink">Confidence:</span>{" "}
                  {(approvalResult.confidence * 100).toFixed(1)}%
                </p>
                <p>
                  <span className="font-semibold text-ink">Model Key:</span> {approvalResult.model_asset_key}
                </p>
                <p>
                  <span className="font-semibold text-ink">Texture:</span> {approvalResult.texture_width} x{" "}
                  {approvalResult.texture_height}
                </p>
                <p>
                  <span className="font-semibold text-ink">UV Strategy:</span> {approvalResult.uv_strategy}
                </p>
                <p>
                  <span className="font-semibold text-ink">Material Slot:</span> {approvalResult.material_slot}
                </p>
                <p>
                  <span className="font-semibold text-ink">Idle Animation:</span>{" "}
                  {approvalResult.idle_animation_name}
                </p>
                <p>
                  <span className="font-semibold text-ink">Inference ID:</span> {approvalResult.inference_id}
                </p>

                <div>
                  <p className="font-semibold text-ink">Palette</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {approvalResult.palette_hex.map((color) => (
                      <span
                        key={color}
                        className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs"
                      >
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-black/10"
                          style={{ backgroundColor: color }}
                        />
                        {color}
                      </span>
                    ))}
                  </div>
                </div>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={approvalResult.texture_asset_url}
                  alt="Generated texture map"
                  className="h-32 w-full rounded border border-indigo-200 object-contain"
                />

                <p className="break-all text-xs">
                  <span className="font-semibold text-ink">Model URL:</span>{" "}
                  <a
                    href={approvalResult.model_asset_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-700 underline"
                  >
                    {approvalResult.model_asset_url}
                  </a>
                </p>
                <p className="break-all text-xs">
                  <span className="font-semibold text-ink">Manifest URL:</span>{" "}
                  <a
                    href={approvalResult.manifest_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-700 underline"
                  >
                    {approvalResult.manifest_url}
                  </a>
                </p>
                <p>
                  <span className="font-semibold text-ink">Message:</span> {approvalResult.message}
                </p>

                <Link
                  href={arLaunchUrl}
                  className="inline-flex rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent"
                >
                  Open AR View
                </Link>
              </div>
            ) : (
              <div className="mt-2 flex h-44 items-center justify-center rounded-lg border border-dashed border-indigo-200 text-sm text-indigo-500">
                Run "Approve & Generate AR" to classify and prepare a textured model handoff.
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
};
