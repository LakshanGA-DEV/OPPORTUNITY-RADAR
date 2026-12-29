import { and, eq, lte, ne, sql } from 'drizzle-orm';
import { db, type Executor } from '@/db/client';
import { apiRateLimits, notifications, opportunities, profiles } from '@/db/schema';
import { planReminders } from '@/lib/reminders';
import { DEFAULT_TIMEZONE } from '@/lib/taxonomy';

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

/**
 * Moves reminders when a listing's deadline changes, so none fires on the old date. A reminder that was
 * already shown comes back if the deadline was extended past it. Acts across accounts, like the above.
 */
export async function rescheduleReminders(tx: Executor, opportunityId: string, now = new Date()) {
  const rows = await tx.select({ n: notifications, timezone: profiles.timezone }).from(notifications).leftJoin(profiles, eq(profiles.userId, notifications.userId))
    .where(and(eq(notifications.opportunityId, opportunityId), ne(notifications.status, 'cancelled')));
  if (!rows.length) return;
  const [o] = await tx.select().from(opportunities).where(eq(opportunities.id, opportunityId));
  if (!o || o.closedAt || (o.expiresAt && o.expiresAt <= now)) return; // Delivery cancels these.
  const dated = o.deadlineKind === 'exact' || o.deadlineKind === 'date_only';
  for (const { n, timezone } of rows) {
    const move = (set: Partial<typeof notifications.$inferInsert>) => tx.update(notifications).set(set).where(eq(notifications.id, n.id));
    if (!dated) {
      if (n.status === 'scheduled') await move({ status: 'cancelled' });
      continue;
    }
    // Planned from the beginning of time, so a moment that has already gone by is still reported.
    const [plan] = planReminders(o, [n.hoursBefore], timezone ?? DEFAULT_TIMEZONE, new Date(0));
    if (!plan || plan.scheduledAt.getTime() === n.scheduledAt.getTime()) continue;
    if (plan.scheduledAt > now) await move({ status: 'scheduled', scheduledAt: plan.scheduledAt, sentAt: null });
    else if (n.status === 'scheduled') await move({ scheduledAt: now });
  }
}
