let csrfToken: string | undefined;

export function setStudioCsrf(value?: string) {
  csrfToken = value;
}

export async function studioFetch(url: string, init?: RequestInit) {
  if (typeof window === "undefined" || !csrfToken) return fetch(url, init);
  const target = new URL(url, window.location.href);
  if (
    target.origin !== window.location.origin ||
    !target.pathname.startsWith("/api/")
  )
    return fetch(url, init);
  const headers = new Headers(init?.headers);
  if (init?.method && init.method !== "GET")
    headers.set("x-csrf-token", csrfToken);
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401 || response.status === 403)
    window.dispatchEvent(new Event("studio-session-check"));
  return response;
}
