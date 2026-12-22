import { adminListingRequest, type AdminListingRequest } from '@/contracts';
import { changeListing } from '@/server/admin';
import { endpoint, uuidParam } from '@/server/http';

export const POST = endpoint<{ id: string }, AdminListingRequest, 'admin'>({ access: 'admin', body: adminListingRequest }, ({ viewer, params, body }) => changeListing(viewer.id, uuidParam(params.id), body));
