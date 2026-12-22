import { endpoint } from '@/server/http';
import { exportAccount } from '@/server/student';

export const GET = endpoint({ access: 'user' }, async ({ viewer }) => new Response(JSON.stringify(await exportAccount(viewer.id), null, 2), {
  headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="opportunity-radar-data.json"', 'cache-control': 'private, no-store' },
}));
