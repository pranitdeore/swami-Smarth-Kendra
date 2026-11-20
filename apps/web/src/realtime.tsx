import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { getToken, wsUrl } from "./api";
import { useAuth } from "./auth";

type RealtimeState = {
  status: "connecting" | "connected" | "offline";
  revision: number;
};

const RealtimeContext = createContext<RealtimeState>({ status: "offline", revision: 0 });

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const [status, setStatus] = useState<"connecting" | "connected" | "offline">("connecting");
  const [revision, setRevision] = useState(0);
  const pingRef = useRef<number | null>(null);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    let stopped = false;
    let socket: WebSocket | null = null;
    let retry: number | undefined;
    let attempts = 0;

    const connect = () => {
      if (stopped) return;
      setStatus("connecting");
      socket = new WebSocket(wsUrl(getToken()));
      socket.onopen = () => {
        attempts = 0;
        setStatus("connected");
        pingRef.current = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) socket.send("ping");
        }, 25000);
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { type?: string };
          if (message.type && message.type !== "pong" && message.type !== "connected") {
            setRevision((value) => value + 1);
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        if (pingRef.current) window.clearInterval(pingRef.current);
        if (stopped) return;
        setStatus("offline");
        const delay = Math.min(15000, 1000 * 2 ** attempts);
        attempts += 1;
        retry = window.setTimeout(connect, delay);
      };
      socket.onerror = () => socket?.close();
    };

    connect();
    return () => {
      stopped = true;
      if (pingRef.current) window.clearInterval(pingRef.current);
      if (retry) window.clearTimeout(retry);
      socket?.close();
    };
  }, [authStatus]);

  return <RealtimeContext.Provider value={{ status, revision }}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeState {
  return useContext(RealtimeContext);
}
