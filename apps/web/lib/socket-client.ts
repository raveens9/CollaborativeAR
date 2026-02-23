"use client";

import type { ClientToServerEvents, ServerToClientEvents } from "@ar/shared";
import { io, type Socket } from "socket.io-client";

let socketInstance: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

const normalizeSocketUrlForDevice = (rawUrl: string): string => {
  if (typeof window === "undefined") {
    return rawUrl;
  }

  try {
    const parsed = new URL(rawUrl);
    if (LOCAL_HOSTNAMES.has(parsed.hostname)) {
      parsed.hostname = window.location.hostname;
    }

    if (window.location.protocol === "https:" && parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
};

const resolveRealtimeUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_REALTIME_URL?.trim();
  if (configured) {
    return normalizeSocketUrlForDevice(configured);
  }

  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    return `${protocol}//${window.location.hostname}:4001`;
  }

  return "http://localhost:4001";
};

export const getSocketClient = (): Socket<ServerToClientEvents, ClientToServerEvents> => {
  if (socketInstance) {
    return socketInstance;
  }

  const realtimeUrl = resolveRealtimeUrl();
  socketInstance = io(realtimeUrl, {
    autoConnect: false,
    transports: ["websocket", "polling"],
    timeout: 10_000,
    reconnection: true,
    reconnectionAttempts: 10
  });

  return socketInstance;
};
