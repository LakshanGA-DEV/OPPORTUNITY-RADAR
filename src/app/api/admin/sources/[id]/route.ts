import { adminSourceRequest } from '@/contracts';
import { syncSource } from '@/ingest/pipeline';
import { recordManualSync, setSourceEnabled } from '@/server/admin';
import { ApiError, endpoint } from '@/server/http';

export const maxDuration = 60;
export const POST = endpoint<{ id: string }, { action: 'sync' | 'enable' | 'disable' }, 'admin'>({ access: 'admin', body: adminSourceRequest, perMinute: 10 }, async ({ viewer, params, body }) => {
  if (body.action !== 'sync') return setSourceEnabled(viewer.id, params.id, body.action === 'enable');
  await recordManualSync(viewer.id, params.id);
  let run;
  try {
    run = await syncSource(params.id, { trigger: 'manual' });
  } catch (error) {
    throw new ApiError(409, error instanceof Error ? error.message : 'The sync could not start.');
  }
  return { status: run.status, received: run.received, created: run.created, updated: run.updated, closed: run.closed, error: run.error };
});
