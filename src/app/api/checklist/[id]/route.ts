import { checklistPatch } from '@/contracts';
import { endpoint, uuidParam } from '@/server/http';
import { setChecklistItem } from '@/server/student';

type P = { id: string };
export const PATCH = endpoint<P, { done: boolean }>({ access: 'user', body: checklistPatch, perMinute: 120 }, ({ viewer, params, body }) => setChecklistItem(viewer.id, uuidParam(params.id), body.done));
export const DELETE = endpoint<P>({ access: 'user' }, ({ viewer, params }) => setChecklistItem(viewer.id, uuidParam(params.id), null));
