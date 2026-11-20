import { useEffect, useRef, useState } from "react";
import { API_URL, loadToken } from "./api";

export type RealtimeState = "connecting" | "connected" | "reconnecting" | "offline";

/**
 * Live management updates over the backend WebSocket.
 *
 * The database stays the source of truth: every event only triggers a debounced
 * refresh, never a direct state patch. Reconnects with exponential backoff and
 * pings every 25 seconds; an unauthorised close (4401) stops retrying.
 */
export function useManagementRealtime(onChange: () => void): RealtimeState {
  const [state, setState] = useState<RealtimeState>("connecting");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let closed = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    let debounce: ReturnType<typeof setTimeout> | null = null;

    const stopTimers = () => {
      if (retry) clearTimeout(retry);
      if (ping) clearInterval(ping);
      if (debounce) clearTimeout(debounce);
      retry = null;
      ping = null;
      debounce = null;
    };

    const connect = async () => {
      const token = await loadToken();
      if (closed) return;
      if (!token) {
        setState("offline");
        return;
      }
      const url = `${API_URL.replace(/^http/, "ws")}/api/v1/ws/management?token=${encodeURIComponent(token)}`;
      socket = new WebSocket(url);

      socket.onopen = () => {
        attempt = 0;
        setState("connected");
        ping = setInterval(() => {
          try {
            socket?.send("ping");
          } catch {
            /* socket closed between pings */
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        const raw = typeof event.data === "string" ? event.data : "";
        try {
          const parsed = JSON.parse(raw) as { type?: string };
          if (parsed.type === "pong") return;
        } catch {
          /* non-JSON frame: still refresh */
        }
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => onChangeRef.current(), 600);
      };

      socket.onclose = (event) => {
        if (ping) clearInterval(ping);
        ping = null;
        if (closed) return;
        if (event.code === 4401) {
          setState("offline");
          return;
        }
        attempt += 1;
        setState("reconnecting");
        retry = setTimeout(() => void connect(), Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)));
      };
    };

    void connect();

    return () => {
      closed = true;
      stopTimers();
      socket?.close();
    };
  }, []);

  return state;
}
