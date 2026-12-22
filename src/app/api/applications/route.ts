import { trackRequest } from '@/contracts';
import { endpoint } from '@/server/http';
import { trackApplication } from '@/server/student';

export const POST = endpoint({ access: 'user', body: trackRequest }, ({ viewer, body }) => trackApplication(viewer.id, body.opportunityId, body.status));
