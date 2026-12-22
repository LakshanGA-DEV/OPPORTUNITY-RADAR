import type { Metadata } from 'next';
import { ListingRow } from '@/components/listing';
import { EmptyState, PageHeader } from '@/components/ui';
import { requireViewer } from '@/server/session';
import { listSaved } from '@/server/student';
import { relations, viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Saved' };

export default async function Saved() {
  const viewer = await requireViewer('/saved');
  const [{ timezone, now }, rows] = await Promise.all([viewContext(), listSaved(viewer.id)]);
  const related = await relations(viewer.id, rows.map((r) => r.listing));
  const over = (a: string) => a === 'closed' || a === 'expired';
  const current = rows.filter((r) => !over(r.listing.availability));
  const past = rows.filter((r) => over(r.listing.availability));
  const list = (items: typeof rows) => <ul className="mt-4">{items.map((r) => <ListingRow key={r.listing.id} l={r.listing} now={now} timezone={timezone} signedIn relation={related.get(r.listing.id)} />)}</ul>;
  return (
    <>
      <PageHeader title="Saved" actions={rows.length > 0 && <a className="btn" href="/api/calendar/mine" download>Export dates to calendar</a>}>Listings you want to come back to.</PageHeader>
      {rows.length === 0 && <EmptyState title="Nothing saved yet" href="/opportunities" action="Browse opportunities"><p>Choose Save on any listing and it will wait for you here.</p></EmptyState>}
      {current.length > 0 && <section><h2 className="sr-only">Current</h2>{list(current)}</section>}
      {past.length > 0 && <section className="mt-12"><h2>Closed or expired</h2>{list(past)}</section>}
    </>
  );
}
