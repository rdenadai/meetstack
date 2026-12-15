import { setStudioCsrf } from "@meetstack/ui";
let csrfToken: string | undefined;
export function setEngagementCsrf(value?: string) {
  csrfToken = value;
  setStudioCsrf(value);
}

export class EngagementError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const isPublic = url.startsWith("/api/public/");
  if (!isPublic && csrfToken && init?.method && init.method !== "GET")
    headers.set("x-csrf-token", csrfToken);
  const base = typeof window === "undefined" ? "http://localhost:3002" : "";
  const res = await fetch(base + url, {
    ...init,
    credentials: isPublic ? "omit" : "same-origin",
    headers,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new EngagementError(
      res.status,
      body.code,
      body.error || body.message || res.statusText,
    );
    if (
      !isPublic &&
      !url.startsWith("/api/auth/") &&
      [401, 403, 503].includes(res.status) &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(
        new CustomEvent("engagement-access-error", { detail: error }),
      );
    }
    throw error;
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
