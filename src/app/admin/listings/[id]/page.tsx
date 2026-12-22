import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AdminActions, ListingEditor } from '@/components/admin';
import { AvailabilityTag, External, PageHeader, TrustTag } from '@/components/ui';
import { adminListing } from '@/server/admin';
import { getProvenance } from '@/server/listings';
import { requireAdmin } from '@/server/session';

export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const l = z.uuid().safeParse(id).success ? await adminListing(id) : null;
  if (!l) notFound();
  const provenance = await getProvenance(l.id);
  const zone = l.deadlineTimezone ?? 'Asia/Kolkata';
  const time = l.deadlineAt ? new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(l.deadlineAt) : '23:59';
  return (
    <>
      <PageHeader title={l.title}><span className="flex flex-wrap items-center gap-3"><TrustTag trust={l.trust} stale={l.trustIsStale} /><AvailabilityTag value={l.availability} /><External href={l.officialUrl}>Official page</External><Link className="link" href={`/opportunities/${l.slug}`}>Public listing</Link></span></PageHeader>
      {l.conflicts.length > 0 && <div className="panel mb-6 !border-signal"><strong>Date conflict</strong>{l.conflicts.map((c) => <p key={c.field + c.sourceId}>{c.field === 'deadlineOn' ? 'Deadline' : 'Event start'}: showing {c.kept}, but {c.sourceId} says {c.other}.</p>)}</div>}
      <AdminActions path={`/api/admin/listings/${l.id}`} name={l.title} actions={[{ label: 'Mark verified', body: { action: 'verify' }, tone: 'primary', ask: 'What did you check? (optional)', done: 'Marked verified.' }, { label: 'Needs verification', body: { action: 'needs_verification' }, ask: 'Why? (optional)', done: 'Updated.' }, l.closedAt || l.verificationStatus === 'rejected' ? { label: 'Restore', body: { action: 'reopen' }, done: 'Restored.' } : { label: 'Close', body: { action: 'close' }, done: 'Closed.' }, { label: 'Reject', body: { action: 'reject' }, tone: 'danger', ask: 'Reason for rejecting', done: 'Rejected.' }]} />
      <h2 className="mb-4 mt-10">Correct details</h2>
      {l.lockedFields.length > 0 && <p className="hint mb-4">Kept as edited, not synced: {l.lockedFields.join(', ')}.</p>}
      <ListingEditor version={l.updatedAt.toISOString()} l={{ ...l, deadlineTime: time, deadlineTimezone: zone }} />
      <h2 className="mt-12">Sources</h2><ul className="mt-3">{provenance.map((p) => <li key={p.name} className="border-t border-line py-3"><External href={p.sourceUrl}>{p.name}</External> <span className="text-muted">first seen {p.firstSeenAt.toISOString().slice(0, 10)}, last seen {p.lastSeenAt.toISOString().slice(0, 16).replace('T', ' ')} UTC</span></li>)}</ul>
    </>
  );
}
