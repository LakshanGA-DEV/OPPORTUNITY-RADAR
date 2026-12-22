import { createHash, timingSafeEqual } from 'node:crypto';
import { pruneSyncRuns, syncDue } from '@/ingest/pipeline';
import { deliverDueNotifications } from '@/server/maintenance';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Called by a scheduler with `Authorization: Bearer <CRON_SECRET>`. It only runs sources that are due,
 * stops starting new ones after 40 seconds, and never calls itself.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return Response.json({ error: 'CRON_SECRET is not configured.' }, { status: 503 });
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`))) return Response.json({ error: 'Not allowed.' }, { status: 401 });
  const runs = await syncDue({ trigger: 'schedule', budgetMs: 40_000 });
  await pruneSyncRuns();
  const reminders = await deliverDueNotifications();
  return Response.json({ ran: runs.map((r) => ({ source: r.sourceId, status: r.status })), reminders });
}
