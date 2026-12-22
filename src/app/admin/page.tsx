import Link from 'next/link';
import { HEALTH, PageHeader } from '@/components/ui';
import { formatAgo } from '@/lib/dates';
import { adminOverview } from '@/server/admin';
import { requireAdmin } from '@/server/session';

export default async function Admin() {
  await requireAdmin();
  const o = await adminOverview();
  const now = new Date();
  const percent = (n: number) => (o.listings.active ? `${Math.round((n / o.listings.active) * 100)}% of current` : '');
  const figures: [string, number, string, string][] = [
    ['Listings in total', o.listings.total, '/admin/listings?view=all', ''], ['Verified and fresh', o.listings.verified, '/admin/listings?view=all', percent(o.listings.verified)], ['Need checking', o.listings.waiting, '/admin/listings?view=review', percent(o.listings.waiting)],
    ['Closed or expired', o.listings.over, '/admin/listings?view=over', ''], ['No confirmed deadline', o.listings.noDeadline, '/admin/listings?view=no_deadline', percent(o.listings.noDeadline)], ['Date conflicts', o.listings.conflicts, '/admin/listings?view=conflicts', ''],
    ['Possible duplicates', o.duplicates, '/admin/duplicates', ''], ['Submissions waiting', o.submissions, '/admin/moderation', ''], ['Open reports', o.reports, '/admin/moderation', ''],
  ];
  return (
    <>
      <PageHeader title="Admin overview" />
      <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{figures.map(([label, n, href, note]) => <li key={label} className="border-t border-line"><Link href={href} className="flex items-baseline justify-between gap-4 py-4 no-underline hover:text-signal"><span>{label}{note && <span className="hint block">{note}</span>}</span><strong className="font-display text-3xl tabular-nums">{n}</strong></Link></li>)}</ul>
      <section className="mt-12" aria-labelledby="health"><h2 id="health">Source health</h2>
        <div className="scroll-x mt-3"><table className="table"><thead><tr><th>Source</th><th>Health</th><th>Last successful read</th><th>Next read</th></tr></thead><tbody>{o.sources.filter((s) => s.adapter !== 'manual').map((s) => <tr key={s.id}><td><Link className="link" href={`/admin/logs?source=${s.id}`}>{s.name}</Link></td><td><span className={`tag ${s.enabled ? HEALTH[s.healthStatus]![1] : ''}`}>{s.enabled ? HEALTH[s.healthStatus]![0] : 'Turned off'}</span></td><td>{s.lastSuccessfulSyncAt ? formatAgo(s.lastSuccessfulSyncAt, now) : 'Never'}</td><td>{!s.enabled ? 'Off' : !s.nextSyncAt || s.nextSyncAt <= now ? 'Due now' : s.nextSyncAt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'}</td></tr>)}</tbody></table></div>
      </section>
      <section className="mt-12" aria-labelledby="errors"><h2 id="errors">Recent retrieval problems</h2>{o.failures.length ? <ul className="mt-3">{o.failures.map(({ run, sourceName }) => <li key={run.id} className="border-t border-line py-3"><strong>{sourceName}</strong> <span className="text-muted">{formatAgo(run.startedAt, now)}</span><p>{run.error ?? run.events[0]?.message ?? 'Finished with warnings'}</p></li>)}</ul> : <p className="mt-2 text-muted">No failed or partial reads on record.</p>}</section>
    </>
  );
}
