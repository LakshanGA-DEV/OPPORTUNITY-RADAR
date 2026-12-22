import { applicationPatch } from '@/contracts';
import { endpoint, uuidParam } from '@/server/http';
import { deleteApplication, updateApplication } from '@/server/student';

type P = { id: string };
export const PATCH = endpoint<P, import('zod').infer<typeof applicationPatch>>({ access: 'user', body: applicationPatch }, ({ viewer, params, body }) => updateApplication(viewer.id, uuidParam(params.id), body));
export const DELETE = endpoint<P>({ access: 'user' }, ({ viewer, params }) => deleteApplication(viewer.id, uuidParam(params.id)));
