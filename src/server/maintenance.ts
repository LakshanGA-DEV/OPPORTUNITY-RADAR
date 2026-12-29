import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { db, type Executor } from '@/db/client';
import { apiRateLimits, applications, notifications, opportunities, profiles } from '@/db/schema';
import { planReminders } from '@/lib/reminders';
import { DEFAULT_TIMEZONE, TERMINAL_APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/taxonomy';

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

type Replan = { opportunityId?: string; /** Only reminders still waiting or stopped, not ones already shown. */ waitingOnly?: boolean };

/**
 * Brings reminders in line with the facts they depend on: the deadline, whether the listing is open, the
 * student's timezone and settings, and the stage of the application. Waiting reminders move. One that was
 * stopped, or already shown for an earlier deadline, comes back if its new time is still ahead.
 *
 * Runs across accounts with the owner connection, or for one student inside `withUser`.
 */
export async function replanReminders(tx: Executor, { opportunityId, waitingOnly }: Replan, now = new Date()) {
  const o = opportunities;
  const rows = await tx.select({
    n: notifications, timezone: profiles.timezone, enabled: profiles.remindersEnabled, stage: applications.status,
    o: { deadlineKind: o.deadlineKind, deadlineAt: o.deadlineAt, deadlineOn: o.deadlineOn, expiresAt: o.expiresAt, closedAt: o.closedAt, verificationStatus: o.verificationStatus },
  }).from(notifications).innerJoin(o, eq(o.id, notifications.opportunityId)).leftJoin(profiles, eq(profiles.userId, notifications.userId))
    .leftJoin(applications, and(eq(applications.userId, notifications.userId), eq(applications.opportunityId, notifications.opportunityId)))
    .where(and(opportunityId ? eq(notifications.opportunityId, opportunityId) : undefined, waitingOnly ? inArray(notifications.status, ['scheduled', 'cancelled']) : undefined));
  for (const { n, timezone, enabled, stage, o: listing } of rows) {
    const move = (set: Partial<typeof notifications.$inferInsert>) => tx.update(notifications).set(set).where(eq(notifications.id, n.id));
    const over = listing.closedAt || (listing.expiresAt && listing.expiresAt <= now) || listing.verificationStatus === 'rejected';
    const ended = stage !== null && TERMINAL_APPLICATION_STATUSES.includes(stage as ApplicationStatus);
    if (over || ended || enabled === false) continue; // Delivery cancels what is still waiting.
    // Planned from the beginning of time, so a moment that has already gone by is still reported.
    const [plan] = planReminders(listing, [n.hoursBefore], timezone ?? DEFAULT_TIMEZONE, new Date(0));
    if (!plan) {
      if (n.status === 'scheduled') await move({ status: 'cancelled' });
      continue;
    }
    const sameTime = plan.scheduledAt.getTime() === n.scheduledAt.getTime();
    if (sameTime && n.status !== 'cancelled') continue;
    if (plan.scheduledAt > now) await move({ status: 'scheduled', scheduledAt: plan.scheduledAt, sentAt: null });
    else if (n.status === 'scheduled') await move({ scheduledAt: now });
  }
}
