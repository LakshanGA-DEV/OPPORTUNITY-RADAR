import Link from 'next/link';
import { AdminActions } from '@/components/admin';
import { AvailabilityTag, External, PageHeader, TrustTag } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { adminListings } from '@/server/admin';
import { requireAdmin } from '@/server/session';

const VIEWS: Record<string, string> = { review: 'Need checking', conflicts: 'Date conflicts', no_deadline: 'No deadline', over: 'Closed or expired', rejected: 'Rejected', all: 'All' };

export default async function Listings({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  await requireAdmin();
  const p = await searchParams;
  const view = p.view && p.view in VIEWS ? p.view : 'review';
  const page = Math.max(1, Math.min(1000, Number.parseInt(p.page ?? '1', 10) || 1));
  const { rows, total, pages } = await adminListings(view, page);
  return (
    <>
      <PageHeader title="Listings">Open the official page and compare the details before you verify a listing.</PageHeader>
      <div className="mb-6 flex flex-wrap gap-2">{Object.entries(VIEWS).map(([k, v]) => <Link key={k} className={`btn btn-small ${k === view ? 'btn-primary' : ''}`} aria-current={k === view ? 'page' : undefined} href={`/admin/listings?view=${k}`}>{v}</Link>)}</div>
      <p className="text-muted">{total} listings</p>
      <ul className="mt-3">{rows.map((l) => (
        <li key={l.id} className="grid gap-x-8 gap-y-3 border-t border-line py-4 md:grid-cols-[1fr_auto]">
          <div className="min-w-0"><h2 className="!text-lg"><Link className="link" href={`/admin/listings/${l.id}`}>{l.title}</Link></h2><p className="text-muted">{l.organization}. {l.deadlineOn ? `Deadline ${formatDate(l.deadlineOn)}` : 'No confirmed deadline'}. <External href={l.officialUrl}>Official page</External></p><p className="mt-1 flex flex-wrap gap-2"><TrustTag trust={l.trust} stale={l.trustIsStale} /><AvailabilityTag value={l.availability} /></p>{l.verificationNote && <p className="hint">{l.verificationNote}</p>}</div>
          <AdminActions path={`/api/admin/listings/${l.id}`} name={l.title} actions={l.verificationStatus === 'rejected' || l.closedAt ? [{ label: 'Restore', body: { action: 'reopen' }, done: 'Restored.' }] : [{ label: 'Mark verified', body: { action: 'verify' }, tone: 'primary', ask: 'What did you check? (optional)', done: 'Marked verified.' }, { label: 'Close', body: { action: 'close' }, done: 'Closed.' }, { label: 'Reject', body: { action: 'reject' }, tone: 'danger', ask: 'Reason for rejecting', done: 'Rejected.' }]} />
        </li>
      ))}</ul>
      {pages > 1 && <nav aria-label="Pages" className="mt-6 flex justify-between">{page > 1 ? <Link className="btn" href={`/admin/listings?view=${view}&page=${page - 1}`}>Previous</Link> : <span />}{page < pages && <Link className="btn" href={`/admin/listings?view=${view}&page=${page + 1}`}>Next</Link>}</nav>}
    </>
  );
}
