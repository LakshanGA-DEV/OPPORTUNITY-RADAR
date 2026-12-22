import { adminDuplicateRequest } from '@/contracts';
import { resolveDuplicate } from '@/server/admin';
import { endpoint, uuidParam } from '@/server/http';

export const POST = endpoint<{ id: string }, import('zod').infer<typeof adminDuplicateRequest>, 'admin'>({ access: 'admin', body: adminDuplicateRequest }, ({ viewer, params, body }) => resolveDuplicate(viewer.id, uuidParam(params.id), body));
