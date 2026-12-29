import { describe, expect, it } from 'vitest';
import { searchQuery } from '@/contracts';
import { toCsv } from '@/lib/csv';
import { activeFilters, searchHref } from '@/lib/filters';
import { googleCalendarUrl } from '@/lib/ics';
import { profileGaps } from '@/lib/recommend';

describe('spreadsheet export', () => {
  it('quotes every cell and doubles quotes', () => expect(toCsv([['a', 'b "c", d'], ['line\ntwo', '']])).toBe('\uFEFF"a","b ""c"", d"\r\n"line\ntwo",""\r\n'));
  it('stops a cell from being run as a formula', () => expect(toCsv([['=HYPERLINK("x")', '+1', '-2', '@me']])).toBe('\uFEFF"\'=HYPERLINK(""x"")","\'+1","\'-2","\'@me"\r\n'));
});

describe('Google Calendar link', () => {
  const base = { uid: 'u', title: 'Deadline: A & B', url: 'https://radar.example/o/a', updatedAt: new Date(0) };
  it('makes an all-day entry when only a date was published', () => {
    const url = new URL(googleCalendarUrl({ ...base, when: { kind: 'dates', start: '2027-01-31', end: null } }));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ action: 'TEMPLATE', text: 'Deadline: A & B', dates: '20270131/20270201' });
  });
  it('keeps an exact time in UTC', () => expect(new URL(googleCalendarUrl({ ...base, when: { kind: 'instant', at: new Date('2027-01-10T18:29:00Z') } })).searchParams.get('dates')).toBe('20270110T182900Z/20270110T182900Z'));
});

describe('active filters', () => {
  const f = searchQuery.parse({ q: 'ml', region: 'india', mode: ['remote', 'hybrid'], free: '1', skill: 'Python', sort: 'deadline', page: '3' });
  it('lists one removable entry per choice', () => expect(activeFilters(f).map((x) => x.label)).toEqual(['Search: ml', 'In India', 'Remote', 'Hybrid', 'Skill: Python', 'No participation fee']));
  it('removes only the chosen one and returns to page one', () => expect(searchHref('/opportunities', f, activeFilters(f)[2]!.without)).toBe('/opportunities?q=ml&mode=hybrid&region=india&skill=Python&free=1&sort=deadline'));
  it('has nothing to show for an ordinary visit', () => expect(activeFilters(searchQuery.parse({}))).toEqual([]));
});

describe('profile gaps', () => {
  it('names what is still needed to judge eligibility and fit', () => expect(profileGaps({ country: 'IN', educationLevel: null, graduationYear: null, programYears: 4, skills: [], interests: ['ai_ml'] })).toEqual(['education level', 'graduation year', 'skills']));
  it('is empty for a full profile', () => expect(profileGaps({ country: 'IN', educationLevel: 'bachelors', graduationYear: 2029, programYears: 4, skills: ['Python'], interests: ['ai_ml'] })).toEqual([]));
});
