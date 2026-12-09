import { apiRoutes } from "@shared/api";
import { sameOriginPrefix } from "./same-origin-prefix";

export interface JsonRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  accessToken?: string | null;
  signal?: AbortSignal;
  cache?: RequestCache;
  /**
   * Optional whole-request deadline in milliseconds. The timeout aborts the
   * fetch and also rejects the returned promise, so a transport that ignores
   * AbortSignal cannot leave the caller pending forever. Invalid values are
   * ignored.
   */
  timeoutMs?: number;
  /** Disables automatic 401 refresh retry for internal session-hydration calls inside `refreshFromCookie`. */
  skipAuthRefresh?: boolean;
}

interface ErrorPayload {
  code?: unknown;
  message?: unknown;
  issues?: unknown;
}

export type AccessTokenRefresher = (failedToken: string) => Promise<string | null>;

let registeredRefresher: AccessTokenRefresher | null = null;

/**
 * Registers the active session's token refresher so any authenticated REST or multipart request
 * that hits an expired/clock-skewed `401` rotates once through `POST /_auth/refresh` and retries.
 */
export function registerAccessTokenRefresher(refresher: AccessTokenRefresher | null): void {
  registeredRefresher = refresher;
}

export async function refreshAccessTokenAfterUnauthorized(failedToken: string): Promise<string | null> {
  if (!registeredRefresher) return null;
  try {
    const refreshed = await registeredRefresher(failedToken);
    return refreshed && refreshed !== failedToken ? refreshed : null;
  } catch {
    return null;
  }
}

/** Same-origin API proxy path; never allow configuration to select a foreign browser origin. */
export function apiBasePath(): string {
  return sameOriginPrefix(import.meta.env.VITE_API_URL, "/api");
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: unknown[];

  constructor(status: number, code: string, message: string, issues: unknown[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

function buildJsonInit(options: JsonRequestOptions, token: string | null): RequestInit {
  const headers = new Headers({ accept: "application/json" });
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);

  return {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: "same-origin",
    cache: options.cache,
    signal: options.signal
  };
}

function validTimeoutMs(timeoutMs: number | undefined): number | null {
  return typeof timeoutMs === "number" && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : null;
}

function checkCallerAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Request cancelled", "AbortError");
}

async function fetchJson(url: string, options: JsonRequestOptions, token: string | null): Promise<Response> {
  checkCallerAbort(options.signal);
  const timeoutMs = validTimeoutMs(options.timeoutMs);
  if (timeoutMs === null) return fetch(url, buildJsonInit(options, token));

  const controller = new AbortController();
  let timedOut = false;
  let rejectTimeout: ((error: Error) => void) | null = null;
  const timeout = new Promise<never>((_resolve, reject) => {
    rejectTimeout = reject;
  });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
    rejectTimeout?.(new ApiError(408, "REQUEST_TIMEOUT", "The request timed out. Try again."));
  }, timeoutMs);
  const onCallerAbort = () => controller.abort(options.signal?.reason);
  if (options.signal) {
    if (options.signal.aborted) controller.abort(options.signal.reason);
    else options.signal.addEventListener("abort", onCallerAbort, { once: true });
  }

  try {
    // Race the fetch so an abort-ignoring transport cannot keep the caller
    // pending after the deadline; the fetch is still aborted for transports
    // that honor the signal.
    return await Promise.race([fetch(url, buildJsonInit({ ...options, signal: controller.signal }, token)), timeout]);
  } catch (error) {
    if (timedOut) throw new ApiError(408, "REQUEST_TIMEOUT", "The request timed out. Try again.");
    throw error;
  } finally {
    clearTimeout(timer);
    rejectTimeout = null;
    options.signal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function requestJson<T>(
  path: string,
  options: JsonRequestOptions = {}
): Promise<T> {
  const url = `${apiBasePath()}${path}`;
  const initialToken = options.accessToken ?? null;
  let response = await fetchJson(url, options, initialToken);
  checkCallerAbort(options.signal);

  if (response.status === 401 && initialToken && !options.skipAuthRefresh && registeredRefresher) {
    const refreshedToken = await refreshAccessTokenAfterUnauthorized(initialToken);
    checkCallerAbort(options.signal);
    if (refreshedToken) {
      response = await fetchJson(url, options, refreshedToken);
    }
  }

  let payload: unknown;
  try {
    payload = response.status === 204 ? undefined : await response.json();
  } catch {
    payload = undefined;
  }

  checkCallerAbort(options.signal);
  if (!response.ok) {
    const errorPayload = payload && typeof payload === "object" ? payload as ErrorPayload : {};
    throw new ApiError(
      response.status,
      typeof errorPayload.code === "string" ? errorPayload.code : "REQUEST_FAILED",
      typeof errorPayload.message === "string" ? errorPayload.message : "The request could not be completed.",
      Array.isArray(errorPayload.issues) ? errorPayload.issues : []
    );
  }

  return payload as T;
}

export const authApiRoutes = apiRoutes.auth;
export const publicApiRoutes = apiRoutes.public;
export const userApiRoutes = apiRoutes.user;
