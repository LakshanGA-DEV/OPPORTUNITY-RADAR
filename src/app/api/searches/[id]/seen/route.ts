import { endpoint, uuidParam } from '@/server/http';
import { markSearchSeen } from '@/server/student';

export const POST = endpoint<{ id: string }>({ access: 'user' }, ({ viewer, params }) => markSearchSeen(viewer.id, uuidParam(params.id)));
