import { endpoint, uuidParam } from '@/server/http';
import { deleteSearch } from '@/server/student';

export const DELETE = endpoint<{ id: string }>({ access: 'user' }, ({ viewer, params }) => deleteSearch(viewer.id, uuidParam(params.id)));
