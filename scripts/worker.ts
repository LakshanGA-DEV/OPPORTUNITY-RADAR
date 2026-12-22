/** Long-running scheduler for a computer or server you control. Serverless hosts use /api/cron/sync instead. */
import './env';
import { closeDb } from '@/db/client';
import { pruneSyncRuns, syncDue } from '@/ingest/pipeline';
import { log } from '@/lib/log';
import { deliverDueNotifications } from '@/server/maintenance';

const EVERY_MS = 5 * 60_000;
let stopping = false;
let wake: () => void = () => {};
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { stopping = true; wake(); });

log('info', 'worker.started');
while (!stopping) {
  try {
    await syncDue({ trigger: 'schedule' });
    await pruneSyncRuns();
    await deliverDueNotifications();
  } catch (error) {
    log('error', 'worker.tick_failed', { error: error instanceof Error ? error.message : String(error) });
  }
  if (!stopping) await new Promise<void>((resolve) => { const timer = setTimeout(resolve, EVERY_MS); wake = () => { clearTimeout(timer); resolve(); }; });
}
await closeDb();
log('info', 'worker.stopped');
