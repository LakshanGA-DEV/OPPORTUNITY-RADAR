import type { Metadata } from 'next';
import Link from 'next/link';
import { DismissReminder } from '@/components/actions';
import { ListingRow } from '@/components/listing';
import { Radar } from '@/components/radar';
import { PageHeader } from '@/components/ui';
import { searchQuery } from '@/contracts';
import { profileGaps } from '@/lib/recommend';
import { describeHours } from '@/lib/reminders';
import { homeData, searchListings } from '@/server/listings';
import { dueReminders, listSearches } from '@/server/student';
import { blipsFor, relations, viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Discover' };

export default async function Discover() {
  const { viewer, profile, timezone, now } = await viewContext();
  const [data, matches, due, searches] = await Promise.all([homeData(null), profile ? searchListings(searchQuery.parse({ sort: 'relevance' }), profile) : null, viewer ? dueReminders(viewer.id) : [], viewer ? listSearches(viewer.id) : []]);
  const withNews = searches.filter((s) => s.fresh > 0);
  const { blips, sectors } = blipsFor(data.plotted, now, timezone, 40);
  const recommended = matches?.items.filter((m) => m.recommendation && m.recommendation.score > 0 && m.recommendation.eligibility.verdict !== 'not_eligible').slice(0, 12) ?? [];
  const related = await relations(viewer?.id, [...recommended, ...data.closing, ...data.recent]);
  const row = { now, timezone, signedIn: !!viewer };
  const gaps = profile ? profileGaps(profile) : [];
  return (
    <>
      <PageHeader title={viewer ? `Welcome back, ${viewer.name.split(' ')[0]}` : 'Discover'}>What needs attention first, then what fits you.</PageHeader>
      {due.length > 0 && (
        <section className="panel mb-10 !border-signal" aria-labelledby="due">
          <h2 id="due">Reminders</h2>
          <ul className="mt-3 grid gap-3">{due.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3"><span><Link className="link font-semibold" href={`/opportunities/${r.listing.slug}`}>{r.listing.title}</Link><span className="block text-muted">Set for {describeHours(r.hoursBefore)} the deadline</span></span><span className="flex items-center gap-2"><DismissReminder id={r.id} title={r.listing.title} /></span></li>
          ))}</ul>
        </section>
      )}
      {withNews.length > 0 && (
        <section className="panel mb-10" aria-labelledby="news">
          <h2 id="news">New in your saved searches</h2>
          <ul className="mt-3 grid gap-2">{withNews.map((s) => <li key={s.id}><Link className="link font-semibold" href={s.href}>{s.name}</Link> <span className="tag tag-signal ml-2">{s.fresh} new</span></li>)}</ul>
        </section>
      )}
      {gaps.length > 0 && <p className="panel mb-10">Add your {gaps.length === 1 ? gaps[0] : `${gaps.slice(0, -1).join(', ')} and ${gaps.at(-1)}`} to <Link className="link" href="/profile">your profile</Link> for sharper matches and clearer eligibility.</p>}
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)]">
        <section aria-labelledby="matches">
          <h2 id="matches">{profile ? 'Matches for you' : 'Closing soon'}</h2>
          {!profile && <p className="mt-2 text-muted"><Link className="link" href={viewer ? '/profile' : '/sign-up'}>{viewer ? 'Complete your profile' : 'Create an account'}</Link> to see matches with the reason for each one.</p>}
          {profile && recommended.length === 0 && <p className="mt-2 text-muted">Nothing matches yet. Add more interests, skills or places in <Link className="link" href="/profile">your profile</Link>.</p>}
          <ul className="mt-4">{(profile ? recommended : data.closing.map((l) => ({ ...l, recommendation: null }))).map((l) => <ListingRow key={l.id} l={l} {...row} relation={related.get(l.id)} recommendation={l.recommendation} />)}</ul>
        </section>
        <aside aria-label="Deadline radar">{blips.length > 0 && <Radar blips={blips} sectors={sectors} />}</aside>
      </div>
    </>
  );
}
