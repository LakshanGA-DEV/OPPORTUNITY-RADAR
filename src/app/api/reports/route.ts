import { reportRequest } from '@/contracts';
import { createReport } from '@/server/admin';
import { endpoint } from '@/server/http';

export const POST = endpoint({ access: 'public', body: reportRequest, perMinute: 5 }, ({ viewer, body }) => createReport(viewer?.id ?? null, body));
