/** Typed fetch wrapper for the SwamiSeva API. */

/**
 * Production API origin. Override with VITE_API_URL at build time; in
 * development an empty base keeps requests on the Vite proxy (localhost:8000).
 */
const PRODUCTION_API_BASE = "https://swami-seva-backend.onrender.com";
const RAW_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.DEV ? "" : PRODUCTION_API_BASE);
export const API_BASE = RAW_BASE.trim().replace(/\/$/, "");
export const TOKEN_KEY = "ssm_management_token";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

let authToken: string | null = localStorage.getItem(TOKEN_KEY);

export function getToken(): string | null {
  return authToken;
}

export function setToken(token: string | null) {
  authToken = token;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  auth?: boolean;
};

/** Render free services can take ~50s to wake, so reads wait longer than writes. */
const READ_TIMEOUT_MS = 65_000;
const WRITE_TIMEOUT_MS = 45_000;

const inflight = new Map<string, Promise<unknown>>();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function send<T>(path: string, options: Options): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth !== false && authToken) headers.Authorization = `Bearer ${authToken}`;

  const controller = new AbortController();
  let timedOut = false;
  const timer = options.signal
    ? undefined
    : window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, method === "GET" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "include",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? controller.signal,
    });
  } catch {
    throw new ApiError(0, timedOut ? "timeout" : "network");
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let detail = "generic";
    try {
      const data = await response.json();
      detail = typeof data?.detail === "string" ? data.detail : "generic";
    } catch {
      detail = response.status === 401 ? "session_expired" : "generic";
    }
    throw new ApiError(response.status, detail);
  }
  if (contentType.includes("application/json")) return (await response.json()) as T;
  return (await response.text()) as unknown as T;
}

export function api<T>(path: string, options: Options = {}): Promise<T> {
  const method = options.method ?? "GET";
  const dedupeKey =
    method === "GET" && !options.signal ? `${method}:${path}:${authToken ? "auth" : "public"}` : null;
  if (dedupeKey) {
    const pending = inflight.get(dedupeKey) as Promise<T> | undefined;
    if (pending) return pending;
  }

  const run = (async () => {
    try {
      return await send<T>(path, options);
    } catch (err) {
      const retryable =
        method === "GET" && err instanceof ApiError && (err.detail === "network" || err.detail === "timeout");
      if (!retryable) throw err;
      await delay(1500);
      return send<T>(path, options);
    }
  })();

  if (dedupeKey) {
    inflight.set(dedupeKey, run);
    void run.finally(() => inflight.delete(dedupeKey));
  }
  return run;
}

export async function downloadReport(path: string, fallbackName: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!response.ok) throw new ApiError(response.status, "generic");
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = match?.[1] ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function publicWsUrl(): string {
  const base = API_BASE || window.location.origin;
  const url = new URL("/api/v1/ws/public", base);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

export function wsUrl(token: string | null): string {
  const base = API_BASE || window.location.origin;
  const url = new URL("/api/v1/ws/management", base);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  if (token) url.searchParams.set("token", token);
  return url.toString();
}
