import cors from "cors";
import express from "express";
import { existsSync, readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { isAbsolute, resolve } from "node:path";
import {
  ArReadyPayloadSchema,
  CanvasClearPayloadSchema,
  CanvasStrokeEventPayloadSchema,
  type ClientToServerEvents,
  type Role,
  type ServerToClientEvents,
  SessionJoinPayloadSchema,
  TeacherWatchPayloadSchema
} from "@ar/shared";
import { Server } from "socket.io";
import {
  applyStrokeEvent,
  clearCanvas,
  markStudentSocketConnected,
  markStudentSocketDisconnected,
  roomForStudent,
  snapshotAllCanvases,
  snapshotStudentCanvas
} from "./state.js";

const PORT = Number(process.env.REALTIME_PORT ?? 4001);
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGIN ?? "https://localhost:3000,https://127.0.0.1:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);
const ALLOW_ALL_ORIGINS =
  process.env.ALLOW_ALL_ORIGINS === "true" ||
  process.env.NODE_ENV !== "production";
const TLS_ENABLED = process.env.TLS_ENABLED === "true";
const TLS_KEY_PATH = process.env.TLS_KEY_PATH;
const TLS_CERT_PATH = process.env.TLS_CERT_PATH;
const TEACHERS_ROOM = "teachers";

const isOriginAllowed = (origin: string | undefined): boolean => {
  if (ALLOW_ALL_ORIGINS) {
    return true;
  }
  if (!origin) {
    return true;
  }
  return FRONTEND_ORIGINS.includes(origin);
};

const app = express();
app.use(express.json({ limit: "5mb" }));
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed: ${origin ?? "unknown"}`));
    },
    credentials: true
  })
);

app.get("/health", (_request, response) => {
  response.status(200).json({
    service: "realtime",
    status: "ok",
    timestamp: Date.now()
  });
});

const resolveTlsPath = (inputPath: string): string => {
  if (isAbsolute(inputPath)) {
    return inputPath;
  }
  return resolve(process.cwd(), inputPath);
};

const createTransportServer = () => {
  if (!TLS_ENABLED) {
    return createHttpServer(app);
  }

  if (!TLS_KEY_PATH || !TLS_CERT_PATH) {
    throw new Error("TLS is enabled but TLS_KEY_PATH or TLS_CERT_PATH is missing.");
  }

  const resolvedKeyPath = resolveTlsPath(TLS_KEY_PATH);
  const resolvedCertPath = resolveTlsPath(TLS_CERT_PATH);
  if (!existsSync(resolvedKeyPath) || !existsSync(resolvedCertPath)) {
    throw new Error(
      `TLS certificate files not found. key=${resolvedKeyPath} cert=${resolvedCertPath}. Run npm run cert:generate.`
    );
  }

  return createHttpsServer(
    {
      key: readFileSync(resolvedKeyPath),
      cert: readFileSync(resolvedCertPath)
    },
    app
  );
};

const transportServer = createTransportServer();
const io = new Server<ClientToServerEvents, ServerToClientEvents>(transportServer, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed: ${origin ?? "unknown"}`));
    },
    methods: ["GET", "POST"],
    credentials: true
  },
  transports: ["websocket", "polling"]
});

interface SocketMeta {
  role?: Role;
  participantId?: string;
  studentId?: string;
  watchingStudentId?: string;
}

const socketMeta = new Map<string, SocketMeta>();

const emitDashboardSnapshot = (): void => {
  io.to(TEACHERS_ROOM).emit("dashboard:snapshot", snapshotAllCanvases());
};

const emitSystemError = (socketId: string, code: string, message: string): void => {
  io.to(socketId).emit("system:error", { code, message });
};

io.on("connection", (socket) => {
  socketMeta.set(socket.id, {});

  socket.on("session:join", (payload, ack) => {
    const parsed = SessionJoinPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid session payload." });
      emitSystemError(socket.id, "INVALID_JOIN_PAYLOAD", "Session join payload is invalid.");
      return;
    }

    const meta = socketMeta.get(socket.id) ?? {};
    meta.role = parsed.data.role;
    meta.participantId = parsed.data.participantId;

    if (parsed.data.role === "student") {
      const studentId = parsed.data.studentId;
      if (!studentId) {
        ack?.({ ok: false, error: "Student role requires studentId." });
        emitSystemError(socket.id, "STUDENT_ID_REQUIRED", "Student connections must provide studentId.");
        return;
      }

      meta.studentId = studentId;
      socket.join(roomForStudent(studentId));
      const state = markStudentSocketConnected(studentId, socket.id);

      io.to(roomForStudent(studentId)).emit("presence:update", {
        studentId,
        online: state.online
      });

      const snapshot = snapshotStudentCanvas(studentId);
      socket.emit("canvas:sync", { reason: "join", snapshot });
      emitDashboardSnapshot();
      ack?.({ ok: true, data: { role: parsed.data.role, studentId } });
      socketMeta.set(socket.id, meta);
      return;
    }

    socket.join(TEACHERS_ROOM);
    socket.emit("dashboard:snapshot", snapshotAllCanvases());
    ack?.({ ok: true, data: { role: parsed.data.role } });
    socketMeta.set(socket.id, meta);
  });

  socket.on("dashboard:request", (ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta?.role || meta.role !== "teacher") {
      ack?.({ ok: false, error: "Only teachers can request dashboard snapshots." });
      emitSystemError(socket.id, "FORBIDDEN", "Dashboard access is teacher-only.");
      return;
    }

    ack?.({ ok: true, data: snapshotAllCanvases() });
  });

  socket.on("teacher:watch-canvas", (payload, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta?.role || meta.role !== "teacher") {
      ack?.({ ok: false, error: "Only teachers can watch student canvases." });
      emitSystemError(socket.id, "FORBIDDEN", "Canvas watch is teacher-only.");
      return;
    }

    const parsed = TeacherWatchPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid watch payload." });
      emitSystemError(socket.id, "INVALID_WATCH_PAYLOAD", "Unable to watch canvas due to invalid request.");
      return;
    }

    if (meta.watchingStudentId) {
      socket.leave(roomForStudent(meta.watchingStudentId));
    }

    meta.watchingStudentId = parsed.data.studentId;
    socket.join(roomForStudent(parsed.data.studentId));

    const syncPayload = {
      reason: "watch" as const,
      snapshot: snapshotStudentCanvas(parsed.data.studentId)
    };
    socket.emit("canvas:sync", syncPayload);
    ack?.({ ok: true, data: syncPayload });
  });

  socket.on("canvas:stroke", (payload, ack) => {
    const parsed = CanvasStrokeEventPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid stroke payload." });
      emitSystemError(socket.id, "INVALID_STROKE_PAYLOAD", "Stroke data was rejected by validation.");
      return;
    }

    const meta = socketMeta.get(socket.id);
    if (!meta?.role) {
      ack?.({ ok: false, error: "You must join a session before drawing." });
      emitSystemError(socket.id, "SESSION_REQUIRED", "Join a session before drawing.");
      return;
    }

    if (meta.role === "student" && meta.studentId !== parsed.data.studentId) {
      ack?.({ ok: false, error: "Students can only edit their own canvas." });
      emitSystemError(socket.id, "FORBIDDEN", "Students can only draw on their own canvas.");
      return;
    }

    applyStrokeEvent(parsed.data);
    io.to(roomForStudent(parsed.data.studentId)).emit("canvas:stroke", parsed.data);
    emitDashboardSnapshot();
    ack?.({ ok: true, data: { accepted: true } });
  });

  socket.on("canvas:clear", (payload, ack) => {
    const parsed = CanvasClearPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid clear payload." });
      emitSystemError(socket.id, "INVALID_CLEAR_PAYLOAD", "Could not clear canvas due to invalid payload.");
      return;
    }

    const meta = socketMeta.get(socket.id);
    if (!meta?.role) {
      ack?.({ ok: false, error: "You must join a session before clearing a canvas." });
      emitSystemError(socket.id, "SESSION_REQUIRED", "Join a session before clearing.");
      return;
    }

    if (meta.role === "student" && meta.studentId !== parsed.data.studentId) {
      ack?.({ ok: false, error: "Students can only clear their own canvas." });
      emitSystemError(socket.id, "FORBIDDEN", "Students can only clear their own canvas.");
      return;
    }

    clearCanvas(parsed.data);
    io.to(roomForStudent(parsed.data.studentId)).emit("canvas:cleared", parsed.data);
    emitDashboardSnapshot();
    ack?.({ ok: true, data: { cleared: true } });
  });

  socket.on("ar:publish", (payload, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta?.role || meta.role !== "teacher") {
      ack?.({ ok: false, error: "Only teachers can publish AR content." });
      emitSystemError(socket.id, "FORBIDDEN", "AR publish is teacher-only.");
      return;
    }

    const parsed = ArReadyPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid AR publish payload." });
      emitSystemError(socket.id, "INVALID_AR_PAYLOAD", "AR payload validation failed.");
      return;
    }

    io.to(roomForStudent(parsed.data.studentId)).emit("ar:ready", parsed.data);
    ack?.({ ok: true, data: { delivered: true } });
  });

  socket.on("disconnect", () => {
    const meta = socketMeta.get(socket.id);
    socketMeta.delete(socket.id);
    if (!meta?.role || meta.role !== "student" || !meta.studentId) {
      return;
    }

    const state = markStudentSocketDisconnected(meta.studentId, socket.id);
    if (!state) {
      return;
    }

    io.to(roomForStudent(meta.studentId)).emit("presence:update", {
      studentId: meta.studentId,
      online: state.online
    });
    emitDashboardSnapshot();
  });
});

io.engine.on("connection_error", (error) => {
  console.error("[socket.io] connection_error", {
    code: error.code,
    message: error.message,
    context: error.context
  });
});

process.on("unhandledRejection", (error) => {
  console.error("[realtime] unhandledRejection", error);
});

process.on("uncaughtException", (error) => {
  console.error("[realtime] uncaughtException", error);
});

transportServer.listen(PORT, () => {
  const protocol = TLS_ENABLED ? "https" : "http";
  console.log(`[realtime] listening on ${protocol}://localhost:${PORT}`);
});
