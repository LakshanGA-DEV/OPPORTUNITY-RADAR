import type { Metadata } from 'next';
import Link from 'next/link';
import { ListingRow } from '@/components/listing';
import { RemoveSearch } from '@/components/searches';
import { EmptyState, PageHeader } from '@/components/ui';
import { requireViewer } from '@/server/session';
import { listSaved, listSearches } from '@/server/student';
import { relations, viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Saved' };

export default async function Saved() {
  const viewer = await requireViewer('/saved');
  const [{ timezone, now }, rows, searches] = await Promise.all([viewContext(), listSaved(viewer.id), listSearches(viewer.id)]);
  const related = await relations(viewer.id, rows.map((r) => r.listing));
  const over = (a: string) => a === 'closed' || a === 'expired';
  const current = rows.filter((r) => !over(r.listing.availability));
  const past = rows.filter((r) => over(r.listing.availability));
  const list = (items: typeof rows) => <ul className="mt-4">{items.map((r) => <ListingRow key={r.listing.id} l={r.listing} now={now} timezone={timezone} signedIn relation={related.get(r.listing.id)} />)}</ul>;
  return (
    <>
      <PageHeader title="Saved" actions={rows.length > 0 && <a className="btn" href="/api/calendar/mine" download>Export dates to calendar</a>}>Listings and searches you want to come back to.</PageHeader>
      {searches.length > 0 && (
        <section className="mb-12" aria-labelledby="searches">
          <h2 id="searches">Saved searches</h2>
          <ul className="mt-3">{searches.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"><span><Link className="link font-semibold" href={s.href}>{s.name}</Link>{s.fresh > 0 && <span className="tag tag-signal ml-3">{s.fresh} new</span>}</span><span className="flex items-center gap-2"><RemoveSearch id={s.id} name={s.name} /></span></li>
          ))}</ul>
        </section>
      )}
      {rows.length === 0 && <EmptyState title="Nothing saved yet" href="/opportunities" action="Browse opportunities"><p>Choose Save on any listing and it will wait for you here.</p></EmptyState>}
      {current.length > 0 && <section><h2 className={searches.length > 0 ? '' : 'sr-only'}>{searches.length > 0 ? 'Saved listings' : 'Current'}</h2>{list(current)}</section>}
      {past.length > 0 && <section className="mt-12"><h2>Closed or expired</h2>{list(past)}</section>}
    </>
  );
}
