import { describe, expect, it } from 'vitest';
import { searchQuery } from '@/contracts';
import { buildCalendar, foldLine } from '@/lib/ics';
import { localPath } from '@/lib/local-path';
import { planReminders } from '@/lib/reminders';

const now = new Date('2027-01-10T06:00:00Z');
const exact = { deadlineKind: 'exact', deadlineAt: new Date('2027-01-22T18:29:00Z'), deadlineOn: '2027-01-22', expiresAt: new Date('2027-01-22T18:29:00Z'), closedAt: null };
const dateOnly = { deadlineKind: 'date_only', deadlineAt: null, deadlineOn: '2027-01-30', expiresAt: new Date('2027-01-31T12:00:00Z'), closedAt: null };

describe('reminder planning', () => {
  it('counts back from an exact deadline', () => expect(planReminders(exact, [168, 72, 24], 'Asia/Kolkata', now).map((p) => p.scheduledAt.toISOString())).toEqual(['2027-01-15T18:29:00.000Z', '2027-01-19T18:29:00.000Z', '2027-01-21T18:29:00.000Z']));
  it('uses 9 am in the student’s timezone for a date-only deadline', () => {
    expect(planReminders(dateOnly, [24], 'Asia/Kolkata', now)[0]!.scheduledAt.toISOString()).toBe('2027-01-29T03:30:00.000Z');
    expect(planReminders(dateOnly, [24], 'America/New_York', now)[0]!.scheduledAt.toISOString()).toBe('2027-01-29T14:00:00.000Z');
  });
  it('drops times that have passed', () => expect(planReminders(exact, [24 * 30, 24], 'UTC', now).map((p) => p.hoursBefore)).toEqual([24]));
  it('never plans the same moment twice', () => { expect(planReminders(exact, [24, 24, 24], 'UTC', now)).toHaveLength(1); expect(planReminders(dateOnly, [24, 25], 'UTC', now)).toHaveLength(1); });
  it('plans nothing for closed, expired or undated listings', () => {
    expect(planReminders({ ...exact, closedAt: now }, [24], 'UTC', now)).toEqual([]);
    expect(planReminders({ ...exact, expiresAt: now }, [24], 'UTC', now)).toEqual([]);
    expect(planReminders({ ...exact, deadlineKind: 'rolling', deadlineAt: null, deadlineOn: null, expiresAt: null }, [24], 'UTC', now)).toEqual([]);
  });
});

describe('calendar files', () => {
  const entry = { uid: 'x@radar', title: 'Deadline: A, B; C\\D', updatedAt: now };
  it('writes exact deadlines in UTC', () => expect(buildCalendar([{ ...entry, when: { kind: 'instant', at: exact.deadlineAt } }], 'T')).toContain('\r\nDTSTART:20270122T182900Z\r\n'));
  it('writes date-only deadlines as all-day entries with an exclusive end', () => { const f = buildCalendar([{ ...entry, when: { kind: 'dates', start: '2027-01-31', end: null } }], 'T'); expect(f).toContain('DTSTART;VALUE=DATE:20270131'); expect(f).toContain('DTEND;VALUE=DATE:20270201'); });
  it('escapes text so a title cannot add its own lines', () => { const f = buildCalendar([{ ...entry, title: 'x\r\nATTACH:http://bad', when: { kind: 'dates', start: '2027-01-31', end: null } }], 'T'); expect(f).toContain('SUMMARY:x\\nATTACH:http://bad'); expect(f).not.toMatch(/\r\nATTACH/); expect(buildCalendar([{ ...entry, when: { kind: 'dates', start: '2027-01-31', end: null } }], 'T')).toContain('SUMMARY:Deadline: A\\, B\\; C\\\\D'); });
  it('folds long lines at 75 bytes without breaking characters', () => { const line = `SUMMARY:${'தமிழ்🚀'.repeat(20)}`; const folded = foldLine(line); for (const l of folded.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75); expect(folded.replaceAll('\r\n ', '')).toBe(line); });
});

describe('untrusted input', () => {
  it('ignores unknown filter values', () => expect(searchQuery.parse({ category: ['internship', 'nonsense'], mode: 'remote', page: '-4', region: 'mars', free: '1' })).toMatchObject({ category: ['internship'], mode: ['remote'], page: 1, region: 'any', free: true, paid: false }));
  it.each([['//evil.example', '/d'], ['https://evil.example', '/d'], ['/\\evil.example', '/d'], ['/tracker?x=1', '/tracker?x=1'], [undefined, '/d']])('after sign-in, %s goes to %s', (v, out) => expect(localPath(v, '/d')).toBe(out));
});
