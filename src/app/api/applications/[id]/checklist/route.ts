import { checklistAdd } from '@/contracts';
import { endpoint, uuidParam } from '@/server/http';
import { addChecklistItem } from '@/server/student';

export const POST = endpoint<{ id: string }, { label: string }>({ access: 'user', body: checklistAdd }, ({ viewer, params, body }) => addChecklistItem(viewer.id, uuidParam(params.id), body.label));
