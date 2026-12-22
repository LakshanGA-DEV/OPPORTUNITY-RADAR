'use client';

/** Calls this app's API and turns failures into a sentence that can be shown as is. */
export async function api<T = unknown>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? 'That did not work. Try again.');
  return data as T;
}
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'That did not work. Try again.');

/** Leaves with a full page load, so nothing from the previous session stays in the router's cache. */
export function hardNavigate(path: string) {
  const target = new URL(path, window.location.origin);
  window.location.assign(target.href);
}
