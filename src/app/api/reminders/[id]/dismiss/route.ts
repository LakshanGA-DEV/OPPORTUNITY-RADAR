import { endpoint, uuidParam } from '@/server/http';
import { dismissReminder } from '@/server/student';

export const POST = endpoint<{ id: string }>({ access: 'user' }, ({ viewer, params }) => dismissReminder(viewer.id, uuidParam(params.id)));
