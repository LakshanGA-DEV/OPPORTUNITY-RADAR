import 'server-only';
import { CATEGORY_DEFAULTS, type CategorySlug } from '@/lib/taxonomy';
import { buildCalendar, type CalendarEntry } from '@/lib/ics';
import type { Listing } from './listings';

export const siteUrl = () => (process.env.BETTER_AUTH_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export function calendarEntries(l: Listing): CalendarEntry[] {
  const url = `${siteUrl()}/opportunities/${l.slug}`;
  const base = { url, updatedAt: l.updatedAt };
  const out: CalendarEntry[] = [];
  if (l.deadlineOn) {
    out.push({
      ...base, uid: `${l.id}-deadline@opportunity-radar`, title: `Deadline: ${l.title}`,
      description: [`${l.organization}. ${l.deadlineAt ? '' : 'The organizer published a date but no closing time.'}`.trim(), `Apply: ${l.applicationUrl ?? l.officialUrl}`, `Official page: ${l.officialUrl}`].join('\n'),
      when: l.deadlineAt ? { kind: 'instant', at: l.deadlineAt } : { kind: 'dates', start: l.deadlineOn, end: null }, alarmHours: [24],
    });
  }
  if (l.eventStart) {
    out.push({
      ...base, uid: `${l.id}-event@opportunity-radar`, title: l.title, description: `${CATEGORY_DEFAULTS[l.category as CategorySlug].name} by ${l.organization}\nOfficial page: ${l.officialUrl}`, location: l.locationText,
      when: l.eventStartAt ? { kind: 'instant', at: l.eventStartAt } : { kind: 'dates', start: l.eventStart, end: l.eventEnd },
    });
  }
  return out;
}

export function icsResponse(listings: Listing[], name: string, filename: string): Response {
  return new Response(buildCalendar(listings.flatMap(calendarEntries), name), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${filename}.ics"`, 'cache-control': 'private, no-store' },
  });
}
