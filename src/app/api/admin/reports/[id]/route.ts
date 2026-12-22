import { adminReportRequest } from '@/contracts';
import { resolveReport } from '@/server/admin';
import { endpoint, uuidParam } from '@/server/http';

export const POST = endpoint<{ id: string }, { status: 'resolved' | 'dismissed' }, 'admin'>({ access: 'admin', body: adminReportRequest }, ({ viewer, params, body }) => resolveReport(viewer.id, uuidParam(params.id), body.status));
