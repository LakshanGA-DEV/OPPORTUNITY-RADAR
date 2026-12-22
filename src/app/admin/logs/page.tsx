import { PageHeader } from '@/components/ui';
import { recentAudit, recentRuns } from '@/server/admin';
import { requireAdmin } from '@/server/session';

const when = (d: Date) => `${d.toISOString().slice(0, 19).replace('T', ' ')} UTC`;

export default async function Logs({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  await requireAdmin();
  const { source } = await searchParams;
  const [runs, audit] = await Promise.all([recentRuns(typeof source === 'string' ? source : undefined), recentAudit()]);
  return (
    <>
      <PageHeader title="Logs">Every retrieval and every administrator action. The action record cannot be edited or deleted.</PageHeader>
      <h2>Retrievals{source && ` for ${source}`}</h2>
      <div className="scroll-x mt-3"><table className="table"><thead><tr><th>Started</th><th>Source</th><th>Result</th><th>Via</th><th>Received</th><th>Relevant</th><th>New</th><th>Changed</th><th>Closed</th><th>Messages</th></tr></thead><tbody>{runs.map(({ run: r, sourceName }) => <tr key={r.id}><td className="whitespace-nowrap">{when(r.startedAt)}</td><td>{sourceName}</td><td><span className={`tag ${r.status === 'success' ? 'tag-clear' : r.status === 'failed' ? 'tag-alert' : 'tag-signal'}`}>{r.status}</span></td><td>{r.transport}</td><td>{r.received}</td><td>{r.relevant}</td><td>{r.created}</td><td>{r.updated}</td><td>{r.closed}</td><td className="min-w-60">{r.events.length ? <details><summary>{r.events.length} message{r.events.length === 1 ? '' : 's'}</summary><ul>{r.events.map((e, i) => <li key={i}>{e.message}</li>)}</ul></details> : 'None'}</td></tr>)}</tbody></table></div>
      <h2 className="mt-12">Administrator actions</h2>
      <div className="scroll-x mt-3"><table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>{audit.map(({ entry: e, actor }) => <tr key={e.id}><td className="whitespace-nowrap">{when(e.createdAt)}</td><td>{actor ?? 'Command line or deleted account'}</td><td>{e.action}</td><td className="break-all">{e.targetType} {e.targetId}</td><td className="min-w-60 break-words">{Object.keys(e.details).length ? JSON.stringify(e.details) : 'None'}</td></tr>)}</tbody></table></div>
    </>
  );
}
