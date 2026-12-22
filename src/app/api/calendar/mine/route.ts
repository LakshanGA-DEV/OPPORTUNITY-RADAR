import { icsResponse } from '@/server/calendar';
import { endpoint } from '@/server/http';
import { calendarListings } from '@/server/student';

export const GET = endpoint({ access: 'user' }, async ({ viewer }) => icsResponse(await calendarListings(viewer.id), 'Opportunity Radar', 'opportunity-radar'));
