/**
 * Date handling rules used everywhere:
 *  - A deadline published as a plain date stays a plain date. No time is invented for it.
 *  - Instants are stored in UTC and shown in the reader's timezone.
 *  - A date-only deadline counts as passed only when that date is over in the organizer's timezone,
 *    or everywhere on Earth (UTC-12) when the organizer did not name a timezone.
 */

export type DeadlineKind = 'exact' | 'date_only' | 'rolling' | 'not_confirmed';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Offset of `timeZone` from UTC, in milliseconds, at the given instant. */
function offsetAt(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Converts a wall-clock time in a timezone to an instant. Handles daylight-saving changes. */
export function zonedToInstant(date: string, time: string, timeZone: string): Date {
  const naive = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  if (Number.isNaN(naive)) throw new RangeError(`Invalid date or time: ${date} ${time}`);
  const first = naive - offsetAt(new Date(naive), timeZone);
  return new Date(naive - offsetAt(new Date(first), timeZone));
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Calendar date of an instant in a timezone, as YYYY-MM-DD. */
export function dateIn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

/** First instant at which a calendar date is over. */
export function endOfDate(date: string, timeZone: string | null): Date {
  if (timeZone) return zonedToInstant(addDays(date, 1), '00:00', timeZone);
  return new Date(Date.parse(`${addDays(date, 1)}T00:00:00Z`) + 12 * 3_600_000);
}

export type Schedule = {
  deadlineKind: string;
  deadlineAt: Date | null;
  deadlineOn: string | null;
  deadlineTimezone: string | null;
  eventStart: string | null;
  eventEnd: string | null;
  eventStartAt?: Date | null;
  category?: string;
};

/**
 * The deadline decides. Without one, nobody can still join once a hackathon, contest or program has
 * begun. Conferences are the exception: you can attend until the last day.
 */
export function computeExpiry(s: Schedule): Date | null {
  if (s.deadlineKind === 'exact' && s.deadlineAt) return s.deadlineAt;
  if (s.deadlineKind === 'date_only' && s.deadlineOn) return endOfDate(s.deadlineOn, s.deadlineTimezone);
  if (s.category !== 'event' && s.eventStartAt) return s.eventStartAt;
  const lastDay = s.category === 'event' ? (s.eventEnd ?? s.eventStart) : s.eventStart;
  return lastDay ? endOfDate(lastDay, s.deadlineTimezone) : null;
}

export type AvailabilityInput = {
  closedAt: Date | null;
  expiresAt: Date | null;
  opensAt: Date | null;
  opensOn: string | null;
  openEvidence: string | null;
  deadlineTimezone?: string | null;
};

export function availabilityOf(o: AvailabilityInput, now: Date): 'open' | 'upcoming' | 'unconfirmed' | 'closed' | 'expired' {
  if (o.closedAt) return 'closed';
  if (o.expiresAt && o.expiresAt <= now) return 'expired';
  if (o.opensAt && o.opensAt > now) return 'upcoming';
  if (!o.opensAt && o.opensOn) {
    // A plain opening date has certainly arrived only once it has begun in the organizer's timezone (or UTC-12).
    const begins = o.deadlineTimezone ? zonedToInstant(o.opensOn, '00:00', o.deadlineTimezone) : new Date(Date.parse(`${o.opensOn}T12:00:00Z`));
    if (begins > now) return 'upcoming';
  }
  if (o.openEvidence === 'not_yet_open') {
    // The organizer announced an opening date and it has passed; that alone is not proof it opened.
    return o.opensAt || o.opensOn ? 'unconfirmed' : 'upcoming';
  }
  return o.openEvidence === 'open' ? 'open' : 'unconfirmed';
}

/** Whole calendar days from today to the deadline in the reader's timezone. Negative when past. */
export function daysUntil(s: { deadlineAt: Date | null; deadlineOn: string | null }, now: Date, timeZone: string): number | null {
  const target = s.deadlineAt ? dateIn(s.deadlineAt, timeZone) : s.deadlineOn;
  if (!target) return null;
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${dateIn(now, timeZone)}T00:00:00Z`)) / 86_400_000);
}

/** Days until something without a deadline begins. */
export function daysUntilStart(s: { eventStart: string | null; eventStartAt: Date | null }, now: Date, timeZone: string): number | null {
  return daysUntil({ deadlineAt: s.eventStartAt, deadlineOn: s.eventStart }, now, timeZone);
}

export function formatDate(date: string, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: style === 'long' ? 'long' : 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00Z`));
}

export function formatInstant(instant: Date, timeZone: string): string {
  // The Indian English locale writes IST; other zones fall back to an offset such as GMT+1.
  const text = new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short' }).format(instant);
  return timeZone === 'Etc/GMT+12' ? text.replace(/GMT-12(:00)?/, 'Anywhere on Earth') : text;
}

export function formatRange(start: string, end: string | null): string {
  if (!end || end === start) return formatDate(start);
  const [sy, sm] = start.split('-');
  const [ey, em] = end.split('-');
  if (sy === ey && sm === em) return `${Number(start.slice(8))} to ${formatDate(end)}`;
  if (sy === ey) return `${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${start}T00:00:00Z`))} to ${formatDate(end)}`;
  return `${formatDate(start)} to ${formatDate(end)}`;
}

export function formatAgo(instant: Date, now: Date): string {
  const minutes = Math.round((now.getTime() - instant.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  if (minutes < 60 * 36) return rtf.format(-Math.round(minutes / 60), 'hour');
  return rtf.format(-Math.round(minutes / 1440), 'day');
}
