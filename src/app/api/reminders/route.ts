import { reminderRequest } from '@/contracts';
import { endpoint } from '@/server/http';
import { setReminders } from '@/server/student';

/** Sets the full list of reminders for one listing. An empty list removes them. */
export const PUT = endpoint({ access: 'user', body: reminderRequest }, ({ viewer, body }) => setReminders(viewer.id, body.opportunityId, body.hours));
