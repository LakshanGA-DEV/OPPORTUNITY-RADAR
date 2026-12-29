import { endpoint } from '@/server/http';
import { applicationsCsv, getProfile } from '@/server/student';

export const GET = endpoint({ access: 'user' }, async ({ viewer }) => {
  const { profile } = await getProfile(viewer.id);
  return new Response(await applicationsCsv(viewer.id, profile.timezone), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="opportunity-radar-applications.csv"', 'cache-control': 'private, no-store' },
  });
});
