import Link from 'next/link';
import { AdminActions } from '@/components/admin';
import { External, PageHeader } from '@/components/ui';
import { REPORT_REASONS } from '@/contracts';
import { formatDate } from '@/lib/dates';
import { CATEGORY_DEFAULTS, type CategorySlug } from '@/lib/taxonomy';
import { openReports, pendingSubmissions } from '@/server/admin';
import { requireAdmin } from '@/server/session';

export default async function Moderation() {
  await requireAdmin();
  const [submissions, reports] = await Promise.all([pendingSubmissions(), openReports()]);
  return (
    <>
      <PageHeader title="Moderation">Approving publishes a suggestion as “community submitted”. Verify it separately once you have checked every detail.</PageHeader>
      <h2>Suggestions ({submissions.length})</h2>
      {submissions.length === 0 && <p className="mt-2 text-muted">Nothing is waiting.</p>}
      <ul className="mt-3">{submissions.map((s) => <li key={s.id} className="grid gap-4 border-t border-line py-4 md:grid-cols-[1fr_auto]"><div><h3>{s.title}</h3><p className="text-muted">{s.organization}. {CATEGORY_DEFAULTS[s.category as CategorySlug].name}. {s.deadlineOn ? `Deadline ${formatDate(s.deadlineOn)}` : 'No deadline given'}</p><p className="break-all"><External href={s.officialUrl}>{s.officialUrl}</External></p>{s.notes && <p className="mt-1">{s.notes}</p>}</div><AdminActions path={`/api/admin/submissions/${s.id}`} name={s.title} actions={[{ label: 'Approve', body: { action: 'approve' }, tone: 'primary', ask: 'Note (optional)', done: 'Published as community submitted.' }, { label: 'Reject', body: { action: 'reject' }, tone: 'danger', ask: 'Reason for rejecting', done: 'Rejected.' }]} /></li>)}</ul>
      <h2 className="mt-12">Reports ({reports.length})</h2>
      {reports.length === 0 && <p className="mt-2 text-muted">No open reports.</p>}
      <ul className="mt-3">{reports.map(({ report: r, title, slug }) => <li key={r.id} className="grid gap-4 border-t border-line py-4 md:grid-cols-[1fr_auto]"><div><h3>{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS]}</h3><p><Link className="link" href={`/opportunities/${slug}`}>{title}</Link> <Link className="link" href={`/admin/listings/${r.opportunityId}`}>Edit</Link></p>{r.details && <p className="mt-1">{r.details}</p>}</div><AdminActions path={`/api/admin/reports/${r.id}`} name={title} actions={[{ label: 'Mark resolved', body: { status: 'resolved' }, tone: 'primary', done: 'Resolved.' }, { label: 'Dismiss', body: { status: 'dismissed' }, done: 'Dismissed.' }]} /></li>)}</ul>
    </>
  );
}
