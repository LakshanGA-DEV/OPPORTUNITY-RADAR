import { searchRequest } from '@/contracts';
import { endpoint } from '@/server/http';
import { saveSearch } from '@/server/student';

export const POST = endpoint({ access: 'user', body: searchRequest }, ({ viewer, body }) => saveSearch(viewer.id, body.query));
