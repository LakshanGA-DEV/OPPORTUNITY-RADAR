import Link from 'next/link';
import { ListingRow } from '@/components/listing';
import { Radar } from '@/components/radar';
import { formatAgo } from '@/lib/dates';
import { homeData, listCategories } from '@/server/listings';
import { blipsFor, categoryPath, relations, viewContext } from '@/server/view';

export default async function Home() {
  const { viewer, profile, timezone, now } = await viewContext();
  const [data, categories] = await Promise.all([homeData(profile), listCategories()]);
  const { blips, sectors } = blipsFor(data.plotted, now, timezone);
  const related = await relations(viewer?.id, [...data.closing, ...data.recent, ...data.recommended]);
  const row = { now, timezone, signedIn: !!viewer };
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  return (
    <>
      <section className="grid items-center gap-x-14 gap-y-8 pt-8 lg:grid-cols-[1fr_minmax(0,33rem)] lg:pt-4">
        <div>
          <h1 className="!text-[clamp(2.5rem,1.6rem+4vw,4.4rem)] !leading-[1.02]">See every deadline while you can still make it</h1>
          <p className="mt-5 max-w-[46ch] text-lg text-muted">Internships, hackathons, research and developer programs for students. Every listing shows the page it came from and when we last checked it.</p>
          <form action="/opportunities" className="mt-7 flex max-w-xl flex-wrap gap-3" role="search">
            <label htmlFor="home-q" className="sr-only">Search opportunities</label>
            <input id="home-q" name="q" type="search" className="input min-w-0 flex-1 basis-60" placeholder="Machine learning, Bengaluru, CERN…" maxLength={200} />
            <button className="btn btn-primary">Search</button>
          </form>
          <p className="mt-5 text-muted">
            {total} current {total === 1 ? 'listing' : 'listings'} from {data.freshness.total} sources. {data.freshness.last ? `Last update ${formatAgo(data.freshness.last, now)}.` : 'No source has been read yet.'} <Link className="link" href="/sources">See each source</Link>
          </p>
        </div>
        {blips.length > 0 && <Radar blips={blips} sectors={sectors} />}
      </section>

      <section className="mt-14" aria-labelledby="browse">
        <h2 id="browse">Browse by type</h2>
        <ul className="mt-5 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {categories.filter((c) => c.visible).map((c) => (
            <li key={c.slug} className="border-t border-line">
              <Link href={categoryPath(c.slug)} className="group grid grid-cols-[1fr_auto] gap-x-4 py-4 no-underline">
                <span className="font-display text-lg font-semibold group-hover:text-signal">{c.plural}</span>
                <span className="font-display text-lg font-semibold tabular-nums">{data.counts[c.slug] ?? 0}<span className="sr-only"> listings</span></span>
                <span className="col-span-2 text-muted">{c.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {profile ? data.recommended.length > 0 && (
        <section className="mt-14" aria-labelledby="for-you">
          <h2 id="for-you">For you</h2>
          <ul className="mt-5">{data.recommended.map((l) => <ListingRow key={l.id} l={l} {...row} relation={related.get(l.id)} recommendation={l.recommendation} />)}</ul>
          <Link className="btn mt-6" href="/discover">See more matches</Link>
        </section>
      ) : (
        <section className="panel mt-14 flex flex-wrap items-center justify-between gap-5 !p-7" aria-labelledby="personal">
          <div className="max-w-[60ch]"><h2 id="personal">Find out what you can actually apply for</h2><p className="mt-2 text-muted">Add your year, course and skills. We compare them with each listing’s published criteria and say plainly when something is unknown.</p></div>
          <Link className="btn btn-primary" href={viewer ? '/profile' : '/sign-up'}>{viewer ? 'Complete your profile' : 'Create an account'}</Link>
        </section>
      )}

      <section className="mt-14" aria-labelledby="closing">
        <h2 id="closing">Closing in the next two weeks</h2>
        {data.closing.length ? <ul className="mt-5">{data.closing.map((l) => <ListingRow key={l.id} l={l} {...row} relation={related.get(l.id)} />)}</ul> : <p className="mt-3 text-muted">No listing with a confirmed deadline closes in the next two weeks.</p>}
        <Link className="btn mt-6" href="/opportunities?sort=deadline">See all by deadline</Link>
      </section>

      {data.recent.length > 0 && (
        <section className="mt-14" aria-labelledby="recent">
          <h2 id="recent">Most recently verified</h2>
          <ul className="mt-5">{data.recent.map((l) => <ListingRow key={l.id} l={l} {...row} relation={related.get(l.id)} />)}</ul>
        </section>
      )}
    </>
  );
}
