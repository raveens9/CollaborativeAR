import { z } from "zod";

export const RoleSchema = z.enum(["student", "teacher"]);
export type Role = z.infer<typeof RoleSchema>;

export const PointSchema = z.object({
  x: z.number(),
  y: z.number()
});
export type Point = z.infer<typeof PointSchema>;

export const CanvasStrokeSchema = z.object({
  strokeId: z.string().min(1),
  authorId: z.string().min(1),
  color: z.string().min(1),
  size: z.number().positive(),
  points: z.array(PointSchema).min(1),
  createdAt: z.number().int().nonnegative()
});
export type CanvasStroke = z.infer<typeof CanvasStrokeSchema>;

export const StrokePhaseSchema = z.enum(["start", "update", "end"]);
export type StrokePhase = z.infer<typeof StrokePhaseSchema>;

export const SessionJoinPayloadSchema = z.object({
  role: RoleSchema,
  participantId: z.string().min(1),
  studentId: z.string().min(1).optional()
});
export type SessionJoinPayload = z.infer<typeof SessionJoinPayloadSchema>;

export const TeacherWatchPayloadSchema = z.object({
  studentId: z.string().min(1)
});
export type TeacherWatchPayload = z.infer<typeof TeacherWatchPayloadSchema>;

export const CanvasClearPayloadSchema = z.object({
  studentId: z.string().min(1)
});
export type CanvasClearPayload = z.infer<typeof CanvasClearPayloadSchema>;

export const CanvasStrokeEventPayloadSchema = z.object({
  studentId: z.string().min(1),
  phase: StrokePhaseSchema,
  stroke: CanvasStrokeSchema
});
export type CanvasStrokeEventPayload = z.infer<typeof CanvasStrokeEventPayloadSchema>;

export const ArReadyPayloadSchema = z.object({
  studentId: z.string().min(1),
  manifestUrl: z.string().min(1).optional(),
  modelAssetUrl: z.string().min(1).optional(),
  textureAssetUrl: z.string().min(1).optional(),
  predictedLabel: z.string().min(1),
  idleAnimationName: z.string().min(1).default("Idle"),
  inferenceId: z.string().min(1).optional()
}).refine(
  (value) => Boolean(value.manifestUrl) || (Boolean(value.modelAssetUrl) && Boolean(value.textureAssetUrl)),
  {
    message: "AR payload requires manifestUrl, or both modelAssetUrl and textureAssetUrl."
  }
);
export type ArReadyPayload = z.infer<typeof ArReadyPayloadSchema>;

export interface StudentCanvasSnapshot {
  studentId: string;
  online: boolean;
  updatedAt: number;
  committedStrokes: CanvasStroke[];
  inProgressStrokes: CanvasStroke[];
}

export interface DashboardSnapshotPayload {
  generatedAt: number;
  students: StudentCanvasSnapshot[];
}

export interface CanvasSyncPayload {
  reason: "join" | "watch" | "refresh";
  snapshot: StudentCanvasSnapshot;
}

export interface PresenceUpdatePayload {
  studentId: string;
  online: boolean;
}

export interface SystemErrorPayload {
  code: string;
  message: string;
}

export type SocketAck<T> = (response: { ok: true; data: T } | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  "session:join": (payload: SessionJoinPayload, ack?: SocketAck<{ role: Role; studentId?: string }>) => void;
  "dashboard:request": (ack?: SocketAck<DashboardSnapshotPayload>) => void;
  "teacher:watch-canvas": (payload: TeacherWatchPayload, ack?: SocketAck<CanvasSyncPayload>) => void;
  "canvas:stroke": (payload: CanvasStrokeEventPayload, ack?: SocketAck<{ accepted: true }>) => void;
  "canvas:clear": (payload: CanvasClearPayload, ack?: SocketAck<{ cleared: true }>) => void;
  "ar:publish": (payload: ArReadyPayload, ack?: SocketAck<{ delivered: true }>) => void;
}

export interface ServerToClientEvents {
  "dashboard:snapshot": (payload: DashboardSnapshotPayload) => void;
  "canvas:sync": (payload: CanvasSyncPayload) => void;
  "canvas:stroke": (payload: CanvasStrokeEventPayload) => void;
  "canvas:cleared": (payload: CanvasClearPayload) => void;
  "presence:update": (payload: PresenceUpdatePayload) => void;
  "ar:ready": (payload: ArReadyPayload) => void;
  "system:error": (payload: SystemErrorPayload) => void;
}
