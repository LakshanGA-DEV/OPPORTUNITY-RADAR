import { icsResponse } from '@/server/calendar';
import { ApiError, endpoint } from '@/server/http';
import { getListing } from '@/server/listings';

export const GET = endpoint<{ slug: string }, undefined, 'public'>({ access: 'public' }, async ({ params }) => {
  const listing = await getListing(params.slug);
  if (!listing) throw new ApiError(404, 'Not found.');
  if (!listing.deadlineOn && !listing.eventStart) throw new ApiError(404, 'This listing has no confirmed dates to export.');
  return icsResponse([listing], listing.title, listing.slug);
});
