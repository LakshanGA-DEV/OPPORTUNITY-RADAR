/**
 *   npm run sync                      sync every source that is due
 *   npm run sync -- --all             sync every enabled source now
 *   npm run sync -- codeforces ...    sync the named sources now
 *   npm run sync -- --snapshot DIR    replay saved responses instead of using the network
 */
import './env';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '@/db/client';
import { sources } from '@/db/schema';
import { pruneSyncRuns, syncDue, syncSource } from '@/ingest/pipeline';
import { SnapshotTransport } from '@/ingest/transport';
import type { SyncRun } from '@/db/schema';

const args = process.argv.slice(2);
const at = args.indexOf('--snapshot');
const dir = at >= 0 ? args.splice(at, 2)[1] : undefined;
if (at >= 0 && !dir) throw new Error('--snapshot needs a directory');
const all = args.includes('--all');
const named = args.filter((a) => !a.startsWith('--'));
const make = () => (dir ? { transport: new SnapshotTransport(dir) } : {});

let runs: SyncRun[] = [];
if (all || named.length) {
  const ids = named.length ? named : (await db().select({ id: sources.id }).from(sources).where(eq(sources.enabled, true)).orderBy(sources.id)).map((s) => s.id);
  for (const id of ids) runs.push(await syncSource(id, { trigger: 'cli', ...make() }));
} else {
  runs = await syncDue({ trigger: 'cli', ...make() });
  if (!runs.length) console.log('Nothing is due. Use --all to sync anyway.');
}
await pruneSyncRuns();
await closeDb();

if (runs.length) {
  console.table(runs.map((r) => ({ source: r.sourceId, via: r.transport, status: r.status, received: r.received, relevant: r.relevant, new: r.created, updated: r.updated, same: r.unchanged, merged: r.merged, skipped: r.rejected, closed: r.closed, error: r.error?.slice(0, 60) ?? '' })));
}
if (runs.length && runs.every((r) => r.status === 'failed')) process.exitCode = 1;
