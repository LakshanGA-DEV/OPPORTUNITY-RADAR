import { searchQuery } from '@/contracts';
import { endpoint } from '@/server/http';
import { searchListings } from '@/server/listings';

/** Public read API. Takes the same parameters as the explorer page. */
export const GET = endpoint({ access: 'public', perMinute: 60 }, async ({ request }) => {
  const params: Record<string, string | string[]> = {};
  const all = new URL(request.url).searchParams;
  for (const key of new Set(all.keys())) { const v = all.getAll(key); params[key] = v.length > 1 ? v : v[0]!; }
  const { items, ...rest } = await searchListings(searchQuery.parse(params), null);
  return {
    ...rest,
    items: items.map((l) => ({
      slug: l.slug, title: l.title, organization: l.organization, category: l.category, subcategory: l.subcategory, location: l.locationText, countries: l.countries, mode: l.participationMode, availability: l.availability, verification: l.trust, lastVerifiedAt: l.lastVerifiedAt,
      deadline: { kind: l.deadlineKind, date: l.deadlineOn, at: l.deadlineAt, timezone: l.deadlineTimezone }, eventStart: l.eventStart, eventEnd: l.eventEnd, fee: l.feeStatus, compensation: l.compensationType, officialUrl: l.officialUrl, applicationUrl: l.applicationUrl,
    })),
  };
});
