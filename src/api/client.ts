/**
 * The one place the client talks to the server. Every write carries the optional app token
 * (see APP_TOKEN in the README) and every response is checked before it is trusted.
 */
import type { CustomSettings, MediaItem, TrackerState } from "../types";

const TOKEN_KEY = "sot-app-token";

export function getAppToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAppToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage unavailable; the prompt will simply reappear
  }
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public body?: unknown) {
    super(message);
  }
}

function authHeaders(): Record<string, string> {
  const token = getAppToken();
  return token ? { "X-App-Token": token } : {};
}

/** When the server reports a missing/invalid token, ask once and retry. */
function promptForToken(): boolean {
  const entered = window.prompt("This companion server requires an access token (APP_TOKEN). Enter it to save changes:");
  if (entered === null) return false;
  setAppToken(entered.trim());
  return true;
}

export async function apiFetch<T>(path: string, init: RequestInit & { json?: unknown } = {}, retried = false): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...authHeaders(),
      ...(headers || {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });

  const text = await res.text();
  let body: any = undefined;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }

  if (res.status === 401 && body?.tokenRequired && !retried && promptForToken()) {
    return apiFetch<T>(path, init, true);
  }
  if (!res.ok) {
    throw new ApiError((body && typeof body === "object" && (body.error || body.message)) || `Request failed (${res.status})`, res.status, body);
  }
  return body as T;
}

export const api = {
  load: () => apiFetch<{ state: TrackerState; hasProfile: boolean }>("/api/load"),
  saveState: (state: TrackerState) => apiFetch<{ success: boolean }>("/api/save", { method: "POST", json: state }),
  getSettings: () => apiFetch<CustomSettings>("/api/settings"),
  saveSettings: (patch: { autoSync?: Partial<CustomSettings["autoSync"]> }) =>
    apiFetch<{ success: boolean; settings: CustomSettings }>("/api/settings", { method: "POST", json: patch }),
  deleteMedia: (filename: string) => apiFetch<{ success: boolean }>(`/api/media/${encodeURIComponent(filename)}`, { method: "DELETE" }),
  autoSyncStatus: () => apiFetch<{ isRunning: boolean; isSyncing: boolean; isStarting?: boolean; lastSyncedAt: string | null }>("/api/auto-sync/status"),
  startAutoSync: () => apiFetch<{ status: string; message?: string }>("/api/auto-sync/start", { method: "POST", json: {} }),
  stopAutoSync: () => apiFetch<{ status: string }>("/api/auto-sync/stop", { method: "POST", json: {} }),
  importProfile: (payload: unknown) =>
    apiFetch<{ success: boolean; pirateName?: string; message?: string }>("/api/import-profile", { method: "POST", json: payload }),
  forceRecache: () => apiFetch<{ success: boolean; message?: string }>("/api/admin/force-recache", { method: "POST", json: {} }),
  scrapeStatus: () =>
    apiFetch<{
      success: boolean;
      sources: Record<string, { lastAttempt?: string; lastSuccess?: string; lastError?: string; itemCount?: number; warnings: string[]; running?: boolean }>;
    }>("/api/scrape-status"),
};

export interface UploadHandle {
  promise: Promise<MediaItem>;
  abort: () => void;
}

/** Multipart upload with progress reporting (fetch has no upload progress, hence XHR). */
export function uploadMedia(file: File, customName: string, onProgress: (percent: number) => void): UploadHandle {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<MediaItem>((resolve, reject) => {
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    });
    xhr.addEventListener("load", () => {
      let body: any = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON error page
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.url) resolve(body as MediaItem);
      else reject(new Error(body?.error || `Upload failed (${xhr.status})`));
    });
    xhr.addEventListener("error", () => reject(new Error("Upload failed: network error")));
    xhr.addEventListener("abort", () => reject(new Error("Upload cancelled")));
    xhr.open("POST", `/api/upload-media?customName=${encodeURIComponent(customName)}`);
    const token = getAppToken();
    if (token) xhr.setRequestHeader("X-App-Token", token);
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}
