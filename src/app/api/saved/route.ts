import { saveRequest } from '@/contracts';
import { endpoint } from '@/server/http';
import { setSaved } from '@/server/student';

export const POST = endpoint({ access: 'user', body: saveRequest }, async ({ viewer, body }) => {
  await setSaved(viewer.id, body.opportunityId, body.saved);
  return { saved: body.saved };
});
