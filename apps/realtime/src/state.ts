import type {
  CanvasClearPayload,
  CanvasStroke,
  CanvasStrokeEventPayload,
  DashboardSnapshotPayload,
  StudentCanvasSnapshot
} from "@ar/shared";

export interface StudentCanvasState {
  studentId: string;
  socketIds: Set<string>;
  online: boolean;
  updatedAt: number;
  committedStrokes: Map<string, CanvasStroke>;
  inProgressStrokes: Map<string, CanvasStroke>;
}

const canvasState = new Map<string, StudentCanvasState>();

export const roomForStudent = (studentId: string): string => `canvas:${studentId}`;

export const ensureStudentCanvas = (studentId: string): StudentCanvasState => {
  const existing = canvasState.get(studentId);
  if (existing) {
    return existing;
  }

  const created: StudentCanvasState = {
    studentId,
    socketIds: new Set<string>(),
    online: false,
    updatedAt: Date.now(),
    committedStrokes: new Map<string, CanvasStroke>(),
    inProgressStrokes: new Map<string, CanvasStroke>()
  };
  canvasState.set(studentId, created);
  return created;
};

export const markStudentSocketConnected = (studentId: string, socketId: string): StudentCanvasState => {
  const state = ensureStudentCanvas(studentId);
  state.socketIds.add(socketId);
  state.online = true;
  state.updatedAt = Date.now();
  return state;
};

export const markStudentSocketDisconnected = (studentId: string, socketId: string): StudentCanvasState | null => {
  const state = canvasState.get(studentId);
  if (!state) {
    return null;
  }

  state.socketIds.delete(socketId);
  state.online = state.socketIds.size > 0;
  state.updatedAt = Date.now();
  return state;
};

export const applyStrokeEvent = (payload: CanvasStrokeEventPayload): StudentCanvasState => {
  const state = ensureStudentCanvas(payload.studentId);

  if (payload.phase === "start" || payload.phase === "update") {
    state.inProgressStrokes.set(payload.stroke.strokeId, payload.stroke);
  }

  if (payload.phase === "end") {
    state.inProgressStrokes.delete(payload.stroke.strokeId);
    state.committedStrokes.set(payload.stroke.strokeId, payload.stroke);
  }

  state.updatedAt = Date.now();
  return state;
};

export const clearCanvas = (payload: CanvasClearPayload): StudentCanvasState => {
  const state = ensureStudentCanvas(payload.studentId);
  state.inProgressStrokes.clear();
  state.committedStrokes.clear();
  state.updatedAt = Date.now();
  return state;
};

export const snapshotStudentCanvas = (studentId: string): StudentCanvasSnapshot => {
  const state = ensureStudentCanvas(studentId);
  return {
    studentId: state.studentId,
    online: state.online,
    updatedAt: state.updatedAt,
    committedStrokes: Array.from(state.committedStrokes.values()),
    inProgressStrokes: Array.from(state.inProgressStrokes.values())
  };
};

export const snapshotAllCanvases = (): DashboardSnapshotPayload => {
  const students = Array.from(canvasState.values())
    .map((state) => ({
      studentId: state.studentId,
      online: state.online,
      updatedAt: state.updatedAt,
      committedStrokes: Array.from(state.committedStrokes.values()),
      inProgressStrokes: Array.from(state.inProgressStrokes.values())
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    generatedAt: Date.now(),
    students
  };
};
