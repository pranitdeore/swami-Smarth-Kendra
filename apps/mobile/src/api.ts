import * as SecureStore from "expo-secure-store";

/**
 * Central API configuration.
 *
 * Production builds always talk to the live Render backend. `EXPO_PUBLIC_API_URL`
 * can override it (EAS profiles set it explicitly in eas.json); local development
 * falls back to the Android emulator host loopback.
 *
 * Release rule: no localhost / 127.0.0.1 is ever used outside `__DEV__`.
 */
export const PRODUCTION_API_URL = "https://swami-seva-backend.onrender.com";
const DEVELOPMENT_API_URL = "http://10.0.2.2:8000";

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ??
  (typeof __DEV__ !== "undefined" && __DEV__ ? DEVELOPMENT_API_URL : PRODUCTION_API_URL)
)
  .trim()
  .replace(/\/+$/, "");

/** Render free tier can need ~50 s for a cold start; allow it to wake up. */
const REQUEST_TIMEOUT_MS = 75_000;
const TOKEN_KEY = "ssm_management_token";

export class ApiError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

let memoryToken: string | null = null;

export async function loadToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export async function saveToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* secure store unavailable (e.g. web preview) — memory session only */
  }
}

type Options = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown; auth?: boolean };

async function request(path: string, options: Options, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const token = options.auth === false ? null : await loadToken();
  const method = options.method ?? "GET";

  let response: Response;
  try {
    response = await request(path, options, token);
  } catch (err) {
    // One retry for idempotent reads: the first hit may have only warmed the dyno.
    if (method === "GET") {
      try {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        response = await request(path, options, token);
      } catch (retryErr) {
        throw new ApiError(0, (retryErr as Error)?.name === "AbortError" ? "timeout" : "network");
      }
    } else {
      throw new ApiError(0, (err as Error)?.name === "AbortError" ? "timeout" : "network");
    }
  }

  if (!response.ok) {
    let detail = "generic";
    try {
      const data = (await response.json()) as { detail?: unknown };
      detail = typeof data?.detail === "string" ? data.detail : "generic";
    } catch {
      detail = response.status === 401 ? "session_expired" : "generic";
    }
    // Render returns 502/503/504 while a sleeping instance wakes up.
    if ([502, 503, 504].includes(response.status) && detail === "generic") detail = "timeout";
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
