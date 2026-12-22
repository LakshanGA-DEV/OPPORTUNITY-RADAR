import 'server-only';
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { log } from '@/lib/log';
import { getViewer, type Viewer } from './session';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'private, no-store' } });
const MAX_BODY = 32 * 1024;

/** Counts requests in the database, so the limit holds across several server instances. */
export async function limit(key: string, max: number, windowSeconds: number) {
  const start = new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000).toISOString();
  const result = await db().execute<{ count: number }>(sql`
    insert into api_rate_limits (key, window_start, count) values (${key}, ${start}, 1)
    on conflict (key, window_start) do update set count = api_rate_limits.count + 1 returning count`);
  if ((result.rows[0]?.count ?? 0) > max) throw new ApiError(429, 'Too many requests. Wait a minute and try again.');
}

/** Addresses are hashed before they are stored as limit keys. */
export function clientKey(request: Request): string {
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  return createHash('sha256').update(`${address}:${process.env.BETTER_AUTH_SECRET ?? ''}`).digest('hex').slice(0, 24);
}

/** Cross-site request protection for cookie-authenticated writes. */
function checkOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const allowed = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000').origin;
  if (origin !== allowed) throw new ApiError(403, 'This request came from another site.');
}

async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'Send JSON.');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new ApiError(413, 'That is too much text.');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new ApiError(400, 'The request was not valid JSON.'); }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ApiError(400, issue ? `${issue.path.length ? `${issue.path.join('.')}: ` : ''}${issue.message}` : 'Check the form and try again.');
  }
  return result.data;
}

type Context<P> = { params: Promise<P> };
type Access = 'public' | 'user' | 'admin';
type Handler<P, B, A extends Access> = (input: { request: Request; params: P; body: B; viewer: A extends 'public' ? Viewer | null : Viewer }) => Promise<Response | object | void>;

/**
 * Every endpoint goes through here: access check, origin check, rate limit, input validation, and
 * errors that never leak internals.
 */
export function endpoint<P = Record<string, never>, B = undefined, A extends Access = 'user'>(
  options: { access: A; body?: z.ZodType<B>; perMinute?: number }, handler: Handler<P, B, A>,
) {
  return async (request: Request, context: Context<P>): Promise<Response> => {
    try {
      const writes = request.method !== 'GET';
      if (writes) checkOrigin(request);
      const viewer = await getViewer();
      if (options.access !== 'public' && !viewer) throw new ApiError(401, 'Sign in to do this.');
      if (options.access === 'admin' && !viewer?.isAdmin) throw new ApiError(404, 'Not found.');
      const route = new URL(request.url).pathname.split('/').slice(0, 4).join('/');
      if (writes || options.access === 'public') await limit(`${viewer?.id ?? clientKey(request)}:${request.method}:${route}`, options.perMinute ?? 60, 60);
      const body = (options.body ? await readBody(request, options.body) : undefined) as B;
      const result = await handler({ request, params: await context.params, body, viewer: viewer as never });
      return result instanceof Response ? result : json(result ?? { ok: true });
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      const code = (error as { cause?: { code?: string } })?.cause?.code;
      log('error', 'api.failed', { path: new URL(request.url).pathname, method: request.method, kind: error instanceof Error ? error.name : 'unknown', code });
      return json({ error: 'Something went wrong on our side. Your data was not changed. Try again.' }, 500);
    }
  };
}

export const uuidParam = (value: string) => {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new ApiError(404, 'Not found.');
  return parsed.data;
};
