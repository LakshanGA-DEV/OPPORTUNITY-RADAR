import { addDays, zonedToInstant } from './dates';

export type ReminderTarget = { deadlineKind: string; deadlineAt: Date | null; deadlineOn: string | null; expiresAt: Date | null; closedAt: Date | null };
export type PlannedReminder = { hoursBefore: number; scheduledAt: Date };

/** Hour of the day used when a deadline has a date but no published time. */
const MORNING = '09:00';

/**
 * Works out reminder times. Exact deadlines count back in hours. Date-only deadlines count back in
 * whole days and fire at 9 am in the student's timezone, because no closing time was published.
 * Times already in the past are dropped rather than fired late.
 */
export function planReminders(o: ReminderTarget, hours: readonly number[], timeZone: string, now: Date): PlannedReminder[] {
  if (o.closedAt || (o.expiresAt && o.expiresAt <= now)) return [];
  const unique = [...new Set(hours)].filter((h) => Number.isInteger(h) && h > 0).sort((a, b) => b - a);
  const plan: PlannedReminder[] = [];
  for (const h of unique) {
    let at: Date | null = null;
    if (o.deadlineKind === 'exact' && o.deadlineAt) at = new Date(o.deadlineAt.getTime() - h * 3_600_000);
    else if (o.deadlineKind === 'date_only' && o.deadlineOn) at = zonedToInstant(addDays(o.deadlineOn, -Math.max(1, Math.round(h / 24))), MORNING, timeZone);
    if (at && at > now && !plan.some((x) => x.scheduledAt.getTime() === at.getTime())) plan.push({ hoursBefore: h, scheduledAt: at });
  }
  return plan;
}

export const describeHours = (h: number) => (h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'} before` : `${h} hour${h === 1 ? '' : 's'} before`);
