import { submissionRequest } from '@/contracts';
import { createSubmission } from '@/server/admin';
import { endpoint } from '@/server/http';

export const POST = endpoint({ access: 'user', body: submissionRequest, perMinute: 5 }, ({ viewer, body }) => createSubmission(viewer.id, body));
