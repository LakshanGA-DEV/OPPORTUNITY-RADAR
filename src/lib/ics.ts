/** iCalendar (RFC 5545) output. Date-only deadlines become all-day entries; no time is invented. */

export type CalendarEntry = {
  uid: string;
  title: string;
  description?: string;
  url?: string;
  location?: string | null;
  updatedAt: Date;
  when: { kind: 'instant'; at: Date } | { kind: 'dates'; start: string; end: string | null };
  alarmHours?: readonly number[];
};

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const day = (d: string) => d.replaceAll('-', '');
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Lines longer than 75 octets are folded without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n ');
}

export function buildCalendar(entries: CalendarEntry[], name: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Opportunity Radar//Student opportunities//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(name)}`];
  for (const e of entries) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp(e.updatedAt)}`);
    if (e.when.kind === 'instant') {
      lines.push(`DTSTART:${stamp(e.when.at)}`, `DTEND:${stamp(e.when.at)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day(e.when.start)}`, `DTEND;VALUE=DATE:${day(nextDay(e.when.end ?? e.when.start))}`);
    }
    lines.push(`SUMMARY:${escapeText(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push('TRANSP:TRANSPARENT');
    for (const h of e.alarmHours ?? []) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.title)}`, `TRIGGER:-PT${h}H`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/** A link that opens Google Calendar with one entry filled in. Only listing details go in the address. */
export function googleCalendarUrl(e: CalendarEntry): string {
  const dates = e.when.kind === 'instant' ? `${stamp(e.when.at)}/${stamp(e.when.at)}` : `${day(e.when.start)}/${day(nextDay(e.when.end ?? e.when.start))}`;
  const query = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, details: [e.description, e.url].filter(Boolean).join('\n'), ...(e.location ? { location: e.location } : {}) });
  return `https://calendar.google.com/calendar/render?${query}`;
}
