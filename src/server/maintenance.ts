import { and, eq, lte, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { apiRateLimits, notifications } from '@/db/schema';

/**
 * Housekeeping that is safe to run at any time and any number of times. Uses the owner connection
 * because it acts across accounts; it never reads or logs what the rows contain.
 */
export async function deliverDueNotifications(now = new Date()) {
  const at = now.toISOString();
  // Closed or expired listings, and applications that ended, no longer need reminders.
  const cancelled = await db().execute(sql`
    update notifications n set status = 'cancelled'
    from opportunities o
    where n.status = 'scheduled' and o.id = n.opportunity_id
      and (o.closed_at is not null or o.verification_status = 'rejected' or (o.expires_at is not null and o.expires_at <= ${at})
        or exists (select 1 from applications a where a.user_id = n.user_id and a.opportunity_id = n.opportunity_id and a.status in ('withdrawn','rejected','accepted')))`);
  const sent = await db().update(notifications).set({ status: 'sent', sentAt: now }).where(and(eq(notifications.status, 'scheduled'), lte(notifications.scheduledAt, now))).returning({ id: notifications.id });
  await db().delete(apiRateLimits).where(lte(apiRateLimits.windowStart, new Date(now.getTime() - 24 * 3_600_000)));
  return { cancelled: cancelled.rowCount ?? 0, sent: sent.length };
}
