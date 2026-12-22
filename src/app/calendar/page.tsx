import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { addDays, dateIn, formatDate, formatInstant } from '@/lib/dates';
import { describeHours } from '@/lib/reminders';
import { homeData, type Listing } from '@/server/listings';
import { calendarListings, upcomingReminders } from '@/server/student';
import { viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Calendar' };
type Entry = { key: string; date: string; label: string; slug: string; title: string; tone: string };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ month?: string; show?: string }> }) {
  const params = await searchParams;
  const { viewer, timezone, now } = await viewContext();
  const today = dateIn(now, timezone);
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month ?? '') ? params.month! : today.slice(0, 7);
  const mine = !!viewer && params.show !== 'all';
  const [listings, reminders] = await Promise.all([mine ? calendarListings(viewer.id) : homeData(null).then((d) => d.plotted), mine ? upcomingReminders(viewer.id) : []]);

  const entriesOf = (l: Listing): Entry[] => {
    const base = { slug: l.slug, title: l.title };
    const out: Entry[] = [];
    // An exact deadline lands on the reader's own calendar day; a date-only one stays on the published date.
    if (l.deadlineOn) out.push({ ...base, key: `${l.id}d`, date: l.deadlineAt ? dateIn(l.deadlineAt, timezone) : l.deadlineOn, label: 'Deadline', tone: 'tag-alert' });
    if (l.eventStart) out.push({ ...base, key: `${l.id}e`, date: l.eventStartAt ? dateIn(l.eventStartAt, timezone) : l.eventStart, label: 'Starts', tone: 'tag-clear' });
    if (l.opensOn && l.opensOn > today) out.push({ ...base, key: `${l.id}o`, date: l.opensOn, label: 'Opens', tone: 'tag-signal' });
    return out;
  };
  const entries = listings.flatMap(entriesOf).sort((a, b) => a.date.localeCompare(b.date));
  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(first, -lead);
  const shift = (n: number) => { const d = new Date(`${first}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = Array.from({ length: 6 }, (_, w) => cells.slice(w * 7, w * 7 + 7)).filter((w) => w.some((d) => d.startsWith(month)));
  const inMonth = entries.filter((e) => e.date.startsWith(month));
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${first}T00:00:00Z`));
  const keep = params.show === 'all' ? '&show=all' : '';

  return (
    <>
      <PageHeader title="Calendar" actions={mine && listings.length > 0 && <a className="btn" href="/api/calendar/mine" download>Export as .ics</a>}>{mine ? 'Dates for listings you saved or are tracking.' : 'The nearest confirmed deadlines across all listings.'}</PageHeader>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 aria-live="polite">{name}</h2>
        <div className="flex flex-wrap gap-2">
          <Link className="btn btn-small" href={`/calendar?month=${shift(-1)}${keep}`}>Previous month</Link><Link className="btn btn-small" href={`/calendar?month=${shift(1)}${keep}`}>Next month</Link>
          {viewer && <Link className="btn btn-small" href={`/calendar?month=${month}${mine ? '&show=all' : ''}`}>{mine ? 'Show all listings' : 'Show only mine'}</Link>}
        </div>
      </div>
      <div className="hidden lg:block">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">{name}</caption>
          <thead><tr>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <th key={d} scope="col" className="pb-2 text-left font-medium text-muted">{d}</th>)}</tr></thead>
          <tbody>{weeks.map((week) => <tr key={week[0]}>{week.map((d) => (
            <td key={d} className={`relative h-28 overflow-hidden border border-line p-1.5 align-top ${d.startsWith(month) ? '' : 'bg-raised/50 text-muted'}`} aria-current={d === today ? 'date' : undefined}>
              <span className={`inline-grid size-7 place-items-center rounded-full ${d === today ? 'bg-signal font-bold text-ground' : ''}`}>{Number(d.slice(8))}</span>
              <ul className="mt-1 grid gap-1">{entries.filter((e) => e.date === d).slice(0, 3).map((e) => <li key={e.key}><Link href={`/opportunities/${e.slug}`} title={`${e.label}: ${e.title}`} className={`tag ${e.tone} !block truncate no-underline hover:underline`}><span className="sr-only">{e.label}: </span>{e.title}</Link></li>)}{entries.filter((e) => e.date === d).length > 3 && <li className="text-sm text-muted">{entries.filter((e) => e.date === d).length - 3} more below</li>}</ul>
            </td>
          ))}</tr>)}</tbody>
        </table>
        <p className="mt-3 flex gap-3"><span className="tag tag-alert">Deadline</span><span className="tag tag-clear">Starts</span><span className="tag tag-signal">Applications open</span></p>
      </div>
      <section className="mt-10" aria-labelledby="agenda">
        <h2 id="agenda" className="!text-xl">Dates in {name}</h2>
        {inMonth.length === 0 ? <p className="mt-3 text-muted">{mine && listings.length === 0 ? <>Save a listing or <Link className="link" href="/opportunities">track an application</Link> and its dates appear here.</> : 'No confirmed dates this month.'}</p> : (
          <ul className="mt-3">{inMonth.map((e) => <li key={e.key} className="grid grid-cols-[8.5rem_1fr] gap-x-4 border-t border-line py-3"><span className="text-muted">{formatDate(e.date, 'short')}</span><span><span className={`tag ${e.tone} mr-2`}>{e.label}</span><Link className="link" href={`/opportunities/${e.slug}`}>{e.title}</Link></span></li>)}</ul>
        )}
      </section>
      {reminders.length > 0 && <section className="mt-10" aria-labelledby="reminders"><h2 id="reminders" className="!text-xl">Reminders you have set</h2><ul className="mt-3">{reminders.map((r) => <li key={r.id} className="border-t border-line py-3"><Link className="link" href={`/opportunities/${r.listing.slug}`}>{r.listing.title}</Link><span className="block text-muted">{describeHours(r.hoursBefore)}, {formatInstant(r.scheduledAt, timezone)}</span></li>)}</ul></section>}
      <p className="mt-10 text-muted">Times are shown in {timezone.replace('_', ' ')}.</p>
    </>
  );
}
