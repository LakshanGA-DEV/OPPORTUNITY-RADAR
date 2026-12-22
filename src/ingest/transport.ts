import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { SourceError, type FetchedDocument, type Transport } from './types';

/** Only these hosts can ever be contacted by a sync, whatever a source's config says. */
export const ALLOWED_HOSTS = new Set([
  'boards-api.greenhouse.io', 'api.lever.co', 'api.eu.lever.co', 'api.ashbyhq.com', 'codeforces.com', 'raw.githubusercontent.com',
]);

const MAX_BYTES = 30 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
const MAX_RETRY_AFTER_MS = 60_000;
/** Codeforces documents one call per two seconds. One per second is the default elsewhere. */
const HOST_GAP_MS: Record<string, number> = { 'codeforces.com': 2_100 };
const DEFAULT_GAP_MS = 1_000;
const lastCall = new Map<string, number>();

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function parseRetryAfter(value: string | null, now: Date): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - now.getTime());
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new SourceError(`Response is larger than ${MAX_BYTES / 1024 / 1024} MB`, 'format');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export class LiveTransport implements Transport {
  readonly kind = 'live' as const;
  requests = 0;
  constructor(private readonly fetcher: typeof fetch = fetch, private readonly wait: (ms: number) => Promise<void> = sleep) {}

  async get(url: string): Promise<FetchedDocument> {
    const { hostname, protocol } = new URL(url);
    if (protocol !== 'https:' || !ALLOWED_HOSTS.has(hostname)) throw new SourceError(`Host is not on the allowlist: ${hostname}`, 'refused');

    let failure: SourceError = new SourceError('No attempt was made', 'network');
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const gap = (HOST_GAP_MS[hostname] ?? DEFAULT_GAP_MS) - (Date.now() - (lastCall.get(hostname) ?? 0));
      if (gap > 0) await this.wait(gap);
      lastCall.set(hostname, Date.now());
      this.requests++;
      let pause = 2 ** attempt * 1000 + Math.random() * 500;
      try {
        const response = await this.fetcher(url, {
          headers: { accept: 'application/json', 'user-agent': `OpportunityRadar/0.1 (+${process.env.SOURCE_CONTACT_URL || 'https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR'})` },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          redirect: 'error',
        });
        if (response.ok) return { url, body: await readLimited(response), retrievedAt: new Date() };
        await response.body?.cancel();
        if (response.status === 429 || response.status === 503) {
          const asked = parseRetryAfter(response.headers.get('retry-after'), new Date());
          // A long wait means "come back later": give up now and let the next scheduled sync try.
          if (asked !== null && asked > MAX_RETRY_AFTER_MS) throw new SourceError(`Rate limited for ${Math.round(asked / 1000)} seconds`, 'rate_limited');
          pause = asked ?? pause;
          failure = new SourceError(`HTTP ${response.status}`, 'rate_limited', true);
        } else {
          failure = new SourceError(`HTTP ${response.status}`, 'http', response.status >= 500);
        }
      } catch (error) {
        if (error instanceof SourceError) throw error;
        failure = new SourceError(error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown network error', 'network', true);
      }
      if (!failure.retryable || attempt === MAX_ATTEMPTS) break;
      await this.wait(pause);
    }
    throw failure;
  }
}

/**
 * Replays saved responses. A snapshot directory holds `index.json`:
 * [{ "url": "...", "file": "name.json", "fetchedAt": "2026-01-01T00:00:00Z" }]
 */
export class SnapshotTransport implements Transport {
  readonly kind = 'snapshot' as const;
  requests = 0;
  constructor(private readonly dir: string) {}

  async get(url: string): Promise<FetchedDocument> {
    const index = JSON.parse(await readFile(path.join(this.dir, 'index.json'), 'utf8')) as { url: string; file: string; fetchedAt: string }[];
    const entry = index.find((e) => e.url === url);
    if (!entry) throw new SourceError(`No snapshot for ${url}`, 'network');
    this.requests++;
    return { url, body: await readFile(path.join(this.dir, path.basename(entry.file)), 'utf8'), retrievedAt: new Date(entry.fetchedAt) };
  }
}
