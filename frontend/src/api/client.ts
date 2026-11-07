/**
 * Minimal fetch-based API client with JWT storage and automatic refresh.
 * The base URL can be overridden at runtime (Settings screen) so the same
 * build works on web, Android and iOS against any server.
 */

const DEFAULT_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:8000";

const KEYS = {
  base: "ems.apiBase",
  access: "ems.access",
  refresh: "ems.refresh",
  theme: "ems.theme",
};

export function getApiBase(): string {
  return localStorage.getItem(KEYS.base) || DEFAULT_BASE;
}
export function setApiBase(url: string) {
  localStorage.setItem(KEYS.base, url.replace(/\/+$/, ""));
}

/** Turn a server-relative media path (/media/…) into a full URL. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${getApiBase()}${path}`;
}

export function getTokens() {
  return {
    access: localStorage.getItem(KEYS.access),
    refresh: localStorage.getItem(KEYS.refresh),
  };
}
export function setTokens(access: string, refresh?: string) {
  localStorage.setItem(KEYS.access, access);
  if (refresh) localStorage.setItem(KEYS.refresh, refresh);
}
export function clearTokens() {
  localStorage.removeItem(KEYS.access);
  localStorage.removeItem(KEYS.refresh);
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, data: unknown) {
    super(extractMessage(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

function extractMessage(data: unknown): string {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.detail === "string") return obj.detail;
    const parts: string[] = [];
    for (const [key, value] of Object.entries(obj)) {
      const text = Array.isArray(value) ? value.join(" ") : String(value);
      parts.push(key === "non_field_errors" ? text : `${key}: ${text}`);
    }
    return parts.join(" · ");
  }
  return "";
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const { refresh } = getTokens();
        if (!refresh) return false;
        const res = await fetch(`${getApiBase()}/api/auth/refresh/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        setTokens(data.access, data.refresh);
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** multipart form data (file uploads) */
  form?: FormData;
  auth?: boolean;
  query?: Record<string, string | number | boolean | undefined | null>;
}

export async function api<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, form, auth = true, query } = options;
  let url = `${getApiBase()}${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const doFetch = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (!form) headers["Content-Type"] = "application/json";
    if (auth) {
      const { access } = getTokens();
      if (access) headers["Authorization"] = `Bearer ${access}`;
    }
    return fetch(url, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  };

  let res = await doFetch();
  if (res.status === 401 && auth) {
    const ok = await tryRefresh();
    if (ok) res = await doFetch();
    else {
      clearTokens();
      window.dispatchEvent(new Event("ems:logout"));
    }
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/** Accepts either a DRF-paginated payload or a plain array. */
export function unwrapList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { results?: T[] }).results)) {
    return (data as { results: T[] }).results;
  }
  return [];
}

export const themeStorageKey = KEYS.theme;
