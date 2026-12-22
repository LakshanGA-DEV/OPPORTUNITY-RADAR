/** Accepts only paths inside this site, so a crafted link cannot send someone elsewhere after signing in. */
export function localPath(value: string | string[] | undefined, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return fallback;
  try {
    const url = new URL(value, 'http://local.invalid');
    return url.origin === 'http://local.invalid' ? `${url.pathname}${url.search}` : fallback;
  } catch {
    return fallback;
  }
}
