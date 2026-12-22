import { profileRequest } from '@/contracts';
import { endpoint } from '@/server/http';
import { saveProfile } from '@/server/student';

export const PUT = endpoint({ access: 'user', body: profileRequest, perMinute: 30 }, ({ viewer, body }) => saveProfile(viewer.id, body));
