import { describe, expect, it } from 'vitest';
import { addDays, availabilityOf, computeExpiry, dateIn, daysUntil, endOfDate, formatInstant, formatRange, isIsoDate, zonedToInstant } from '@/lib/dates';

const base = { deadlineAt: null, deadlineOn: null, deadlineTimezone: null, eventStart: null, eventEnd: null };
const open = { closedAt: null, expiresAt: null, opensAt: null, opensOn: null, openEvidence: 'open' };
const at = (s: string) => new Date(s);

describe('timezone conversion', () => {
  it('converts Indian time to UTC', () => expect(zonedToInstant('2026-12-24', '23:59', 'Asia/Kolkata').toISOString()).toBe('2026-12-24T18:29:00.000Z'));
  it('uses winter and summer offsets', () => {
    expect(zonedToInstant('2027-01-21', '23:59', 'Europe/Zurich').toISOString()).toBe('2027-01-21T22:59:00.000Z');
    expect(zonedToInstant('2027-07-21', '23:59', 'Europe/Zurich').toISOString()).toBe('2027-07-21T21:59:00.000Z');
  });
  it('is right on both sides of a daylight-saving change', () => {
    expect(zonedToInstant('2027-03-14', '01:30', 'America/New_York').toISOString()).toBe('2027-03-14T06:30:00.000Z');
    expect(zonedToInstant('2027-03-14', '03:30', 'America/New_York').toISOString()).toBe('2027-03-14T07:30:00.000Z');
  });
  it('handles Anywhere on Earth', () => expect(zonedToInstant('2027-11-28', '23:59', 'Etc/GMT+12').toISOString()).toBe('2027-11-29T11:59:00.000Z'));
  it('rejects nonsense', () => expect(() => zonedToInstant('2027-13-01', '10:00', 'UTC')).toThrow(RangeError));
});

describe('date validation', () => {
  it.each([['2028-02-29', true], ['2027-02-29', false], ['2027-02-30', false], ['27-01-01', false], ['2027-1-1', false], ['', false]])('%s is %s', (d, ok) => expect(isIsoDate(d)).toBe(ok));
  it('adds days across a leap day', () => expect(addDays('2028-02-28', 2)).toBe('2028-03-01'));
});

describe('expiry', () => {
  it('uses the exact time when published', () => expect(computeExpiry({ ...base, deadlineKind: 'exact', deadlineAt: at('2027-01-01T10:00:00Z'), deadlineOn: '2027-01-01' })).toEqual(at('2027-01-01T10:00:00Z')));
  it('ends a date-only deadline when the date is over in the organizer’s timezone', () => expect(computeExpiry({ ...base, deadlineKind: 'date_only', deadlineOn: '2027-01-10', deadlineTimezone: 'Asia/Kolkata' })).toEqual(at('2027-01-10T18:30:00Z')));
  it('waits until the date is over everywhere when no timezone is known', () => expect(endOfDate('2027-01-10', null)).toEqual(at('2027-01-11T12:00:00Z')));
  it('closes an undated hackathon when it starts, but a conference when it ends', () => {
    const event = { ...base, deadlineKind: 'not_confirmed', eventStart: '2027-01-30', eventEnd: '2027-01-31', deadlineTimezone: 'UTC' };
    expect(computeExpiry({ ...event, category: 'hackathon' })).toEqual(at('2027-01-31T00:00:00Z'));
    expect(computeExpiry({ ...event, category: 'event' })).toEqual(at('2027-02-01T00:00:00Z'));
  });
  it('never expires a rolling program', () => expect(computeExpiry({ ...base, deadlineKind: 'rolling' })).toBeNull());
});

describe('availability', () => {
  const now = at('2027-01-10T06:00:00Z');
  it('is expired at the exact instant of the deadline', () => {
    expect(availabilityOf({ ...open, expiresAt: at('2027-01-10T06:00:00Z') }, now)).toBe('expired');
    expect(availabilityOf({ ...open, expiresAt: at('2027-01-10T06:00:01Z') }, now)).toBe('open');
  });
  it('never claims open without evidence', () => expect(availabilityOf({ ...open, openEvidence: null }, now)).toBe('unconfirmed'));
  it('does not assume an announced opening actually happened', () => {
    const planned = { ...open, openEvidence: 'not_yet_open', opensAt: at('2027-01-12T00:00:00Z') };
    expect(availabilityOf(planned, now)).toBe('upcoming');
    expect(availabilityOf(planned, at('2027-01-13T00:00:00Z'))).toBe('unconfirmed');
  });
  it('puts closed before every other state', () => expect(availabilityOf({ ...open, closedAt: now, expiresAt: at('2020-01-01T00:00:00Z') }, now)).toBe('closed'));
});

describe('display', () => {
  it('counts calendar days in the reader’s timezone', () => {
    const s = { deadlineAt: at('2027-01-10T19:00:00Z'), deadlineOn: '2027-01-10' };
    expect(daysUntil(s, at('2027-01-10T06:00:00Z'), 'Asia/Kolkata')).toBe(1);
    expect(daysUntil(s, at('2027-01-10T06:00:00Z'), 'UTC')).toBe(0);
  });
  it('keeps a date-only deadline on its published date in every timezone', () => {
    const s = { deadlineAt: null, deadlineOn: '2027-01-12' };
    expect(daysUntil(s, at('2027-01-10T20:00:00Z'), 'Asia/Kolkata')).toBe(1);
    expect(daysUntil(s, at('2027-01-10T20:00:00Z'), 'America/Los_Angeles')).toBe(2);
  });
  it('names the timezone it shows', () => expect(formatInstant(at('2027-01-21T22:59:00Z'), 'Asia/Kolkata')).toMatch(/22 January 2027.*4:29\s?am.*IST/i));
  it('formats ranges', () => { expect(formatRange('2027-01-09', '2027-01-10')).toBe('9 to 10 January 2027'); expect(formatRange('2027-01-09', '2027-01-09')).toBe('9 January 2027'); });
  it('finds the local date of an instant', () => expect(dateIn(at('2026-12-31T20:00:00Z'), 'Asia/Kolkata')).toBe('2027-01-01'));
});
