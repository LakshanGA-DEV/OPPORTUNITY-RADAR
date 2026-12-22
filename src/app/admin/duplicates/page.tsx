import { AdminActions } from '@/components/admin';
import { External, PageHeader } from '@/components/ui';
import { openDuplicates } from '@/server/admin';
import { requireAdmin } from '@/server/session';

export default async function Duplicates() {
  await requireAdmin();
  const pairs = await openDuplicates();
  return (
    <>
      <PageHeader title="Possible duplicates">These look alike but were not certain enough to merge automatically. Merging keeps every source reference.</PageHeader>
      {pairs.length === 0 && <p className="text-muted">No pairs to review.</p>}
      <ul>{pairs.map((p) => <li key={p.id} className="border-t border-line py-6"><p className="mb-3 text-muted">{Math.round(Number(p.score) * 100)}% alike. {p.reasons.join(', ')}.</p><div className="grid gap-5 md:grid-cols-2">{[p.left, p.right].map((o) => <div key={o.id} className="panel"><h2 className="!text-lg">{o.title}</h2><p className="text-muted">{o.organization}{o.locationText && `, ${o.locationText}`}</p><p>{o.deadlineOn ? `Deadline ${o.deadlineOn}` : o.eventStart ? `Starts ${o.eventStart}` : 'No dates'}</p><p className="mb-3 break-all"><External href={o.officialUrl}>{o.officialUrl}</External></p><AdminActions path={`/api/admin/duplicates/${p.id}`} name={o.title} actions={[{ label: 'Keep this one', body: { action: 'merge', keepId: o.id }, done: 'Merged.' }]} /></div>)}</div><div className="mt-3"><AdminActions path={`/api/admin/duplicates/${p.id}`} name={`${p.left.title} and ${p.right.title}`} actions={[{ label: 'They are different', body: { action: 'distinct' }, done: 'Kept apart.' }]} /></div></li>)}</ul>
    </>
  );
}
