import type { Metadata } from 'next';
import { External, HEALTH, PageHeader } from '@/components/ui';
import { formatAgo } from '@/lib/dates';
import { listSources } from '@/server/listings';
import { viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Sources' };

export default async function Sources() {
  const [sources, { now }] = await Promise.all([listSources(), viewContext()]);
  return (
    <>
      <PageHeader title="Where listings come from">We only read feeds that their owners publish for this purpose, and we never get around logins, paywalls or bot checks. If a source stops responding, its listings stay visible and are marked for re-checking.</PageHeader>
      <ul>{sources.map((s) => (
        <li key={s.id} className="grid gap-x-10 gap-y-2 border-t border-line py-5 md:grid-cols-[1fr_14rem]">
          <div><h2 className="!text-lg"><External href={s.homepage}>{s.name}</External></h2><p className="mt-1">{s.retrievalMethod}{s.documentationUrl && <> (<External href={s.documentationUrl}>documentation</External>)</>}</p><p className="text-muted">{s.permissionNote}</p></div>
          <div>{s.adapter === 'manual' ? <span className="tag">Reviewed by people</span> : <><span className={`tag ${s.enabled ? HEALTH[s.healthStatus]![1] : ''}`}>{s.enabled ? HEALTH[s.healthStatus]![0] : 'Turned off'}</span><p className="mt-1.5 text-muted">{s.lastSuccessfulSyncAt ? `Last read ${formatAgo(s.lastSuccessfulSyncAt, now)}` : 'No successful read yet'}<br />Read every {s.syncIntervalMinutes >= 1440 ? `${s.syncIntervalMinutes / 1440 === 1 ? 'day' : `${s.syncIntervalMinutes / 1440} days`}` : `${s.syncIntervalMinutes / 60} hours`}</p></>}</div>
        </li>
      ))}</ul>
    </>
  );
}
