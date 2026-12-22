import { adminSubmissionRequest } from '@/contracts';
import { reviewSubmission } from '@/server/admin';
import { endpoint, uuidParam } from '@/server/http';

export const POST = endpoint<{ id: string }, import('zod').infer<typeof adminSubmissionRequest>, 'admin'>({ access: 'admin', body: adminSubmissionRequest }, ({ viewer, params, body }) => reviewSubmission(viewer.id, uuidParam(params.id), body));
