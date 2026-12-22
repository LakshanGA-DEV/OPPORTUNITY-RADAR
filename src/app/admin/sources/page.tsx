import Link from 'next/link';
import { AdminActions } from '@/components/admin';
import { HEALTH, PageHeader } from '@/components/ui';
import { formatAgo } from '@/lib/dates';
import { listSources } from '@/server/listings';
import { requireAdmin } from '@/server/session';

export default async function AdminSources() {
  await requireAdmin();
  const sources = (await listSources()).filter((s) => s.adapter !== 'manual');
  const now = new Date();
  return (
    <>
      <PageHeader title="Sources">Turning a source off keeps its listings; they age into “due for re-checking”.</PageHeader>
      <ul>{sources.map((s) => <li key={s.id} className="grid gap-4 border-t border-line py-4 md:grid-cols-[1fr_auto]"><div><h2 className="!text-lg">{s.name}</h2><p className="text-muted">{s.retrievalMethod}. Read every {s.syncIntervalMinutes / 60} hours. {s.lastSuccessfulSyncAt ? `Last success ${formatAgo(s.lastSuccessfulSyncAt, now)}.` : 'Never read.'} <Link className="link" href={`/admin/logs?source=${s.id}`}>Logs</Link></p><span className={`tag mt-1 ${s.enabled ? HEALTH[s.healthStatus]![1] : ''}`}>{s.enabled ? HEALTH[s.healthStatus]![0] : 'Turned off'}</span>{s.lastError && <p className="error mt-1">{s.lastError}</p>}</div><AdminActions path={`/api/admin/sources/${s.id}`} name={s.name} actions={s.enabled ? [{ label: 'Sync now', body: { action: 'sync' }, tone: 'primary', done: 'Sync finished.' }, { label: 'Turn off', body: { action: 'disable' }, done: 'Turned off.' }] : [{ label: 'Turn on', body: { action: 'enable' }, done: 'Turned on.' }]} /></li>)}</ul>
    </>
  );
}
