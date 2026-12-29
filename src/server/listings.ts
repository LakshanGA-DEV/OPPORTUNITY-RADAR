import 'server-only';
import { and, asc, count, desc, eq, getTableColumns, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { cache } from 'react';
import type { SearchQuery } from '@/contracts';
import { db } from '@/db/client';
import { categories, opportunities, opportunitySources, sources, type Opportunity, type Profile } from '@/db/schema';
import { availabilityOf } from '@/lib/dates';
import { recommend, type Recommendation } from '@/lib/recommend';
import type { Availability, Verification } from '@/lib/taxonomy';

export const PAGE_SIZE = 20;
const { search: _search, ...columns } = getTableColumns(opportunities);

export type Listing = Opportunity & { availability: Availability; trust: Verification; trustIsStale: boolean };

/** Adds the two facts that depend on the current time: availability and whether the check is still fresh. */
export function present(o: Opportunity, now = new Date()): Listing {
  const stale = o.verificationStatus === 'verified' && (!o.lastVerifiedAt || now.getTime() - o.lastVerifiedAt.getTime() > o.staleAfterHours * 3_600_000);
  return { ...o, availability: availabilityOf(o, now), trust: stale ? 'needs_verification' : (o.verificationStatus as Verification), trustIsStale: stale };
}

const o = opportunities;
const isPublic = ne(o.verificationStatus, 'rejected');
export const notOver = sql`(${o.closedAt} is null and (${o.expiresAt} is null or ${o.expiresAt} > now()))`;
const deadlineOrder = sql`coalesce(${o.deadlineAt}, (${o.deadlineOn}::timestamp at time zone 'UTC') + interval '1 day')`;
const closingWithin = (days: number) => and(notOver, sql`${deadlineOrder} is not null and ${deadlineOrder} <= now() + make_interval(days => ${days})`, sql`(${o.opensAt} is null or ${o.opensAt} <= now())`, sql`(${o.opensOn} is null or ${o.opensOn} <= current_date)`)!;
const likeText = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
const tsQuery = (q: string) => sql`websearch_to_tsquery('english', ${q.replace(/\//g, ' ')})`;

function conditions(f: SearchQuery): SQL[] {
  const c: SQL[] = [isPublic];
  if (!f.past) c.push(notOver);
  if (f.q) c.push(sql`(${o.search} @@ ${tsQuery(f.q)} or ${o.title} ilike ${likeText(f.q)} or ${o.organization} ilike ${likeText(f.q)})`);
  if (f.category.length) c.push(inArray(o.category, f.category));
  if (f.field.length) c.push(inArray(o.subcategory, f.field));
  if (f.mode.length) c.push(inArray(o.participationMode, f.mode));
  if (f.region === 'india') c.push(sql`'IN' = any(${o.countries})`);
  if (f.region === 'international') c.push(sql`(cardinality(${o.countries}) > 0 and exists (select 1 from unnest(${o.countries}) x where x <> 'IN'))`);
  if (f.region === 'open_to_india') c.push(sql`(${o.eligibilityScope} = 'global' or (${o.eligibilityScope} = 'global_except' and not 'IN' = any(${o.excludedCountries})) or (${o.eligibilityScope} = 'countries' and 'IN' = any(${o.eligibilityCountries})))`);
  if (f.place) c.push(sql`concat_ws(' ', ${o.locationText}, ${o.city}, ${o.region}, ${o.searchText}) ilike ${likeText(f.place)}`);
  if (f.skill) c.push(sql`exists (select 1 from unnest(${o.skills}) s where s ilike ${likeText(f.skill)})`);
  if (f.free) c.push(eq(o.feeStatus, 'free'));
  if (f.paid) c.push(eq(o.compensationType, 'paid'));
  if (f.closing) c.push(closingWithin(7));
  if (f.beginner) c.push(eq(o.beginnerFriendly, true));
  if (f.verified) c.push(sql`(${o.verificationStatus} = 'verified' and ${o.lastVerifiedAt} > now() - make_interval(hours => ${o.staleAfterHours}))`);
  return c;
}

export type SearchResult = { items: (Listing & { recommendation: Recommendation | null })[]; total: number; page: number; pages: number; sort: NonNullable<SearchQuery['sort']> };

export async function searchListings(f: SearchQuery, profile: Profile | null): Promise<SearchResult> {
  const where = and(...conditions(f));
  const sort = f.sort ?? (f.q || profile ? 'relevance' : 'deadline');
  // Eligibility is worked out here rather than in SQL, so this filter reads every match before paging.
  const onlyEligible = f.eligible && !!profile;
  const now = new Date();
  const totalQuery = db().select({ n: count() }).from(o).where(where);

  const order = sort === 'newest' ? [desc(o.firstDiscoveredAt)] : sort === 'relevance' && f.q ? [sql`(lower(${o.title}) = lower(${f.q})) desc`, sql`(${o.title} ilike ${likeText(f.q)} or ${o.organization} ilike ${likeText(f.q)}) desc`, sql`ts_rank(${o.search}, ${tsQuery(f.q)}) desc`, sql`${deadlineOrder} asc nulls last`] : [sql`${deadlineOrder} asc nulls last`, desc(o.firstDiscoveredAt)];
  // Without search words, "best match" means the profile score, which is also computed here.
  const byScore = sort === 'relevance' && !f.q && !!profile;
  // With search words the text decides the order, except that roles ruled out for this student come last.
  const byFit = sort === 'relevance' && !!f.q && !!profile;
  if (profile && (byScore || byFit || onlyEligible)) {
    const rows = await db().select(columns).from(o).where(where).orderBy(...order, asc(o.id)).limit(2000);
    let found = rows.map((r) => ({ ...present(r, now), recommendation: recommend(r, profile) }));
    if (onlyEligible) found = found.filter((l) => l.recommendation.eligibility.verdict !== 'not_eligible');
    if (byFit) {
      const last = (l: (typeof found)[number]) => Number(l.recommendation.eligibility.verdict === 'not_eligible' && l.title.toLowerCase() !== f.q.toLowerCase());
      found.sort((a, b) => last(a) - last(b));
    }
    if (byScore) found.sort((a, b) => b.recommendation.score - a.recommendation.score || (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity) || a.id.localeCompare(b.id));
    const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
    const page = Math.min(f.page, pages);
    return { items: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: found.length, page, pages, sort };
  }
  const [{ n: total } = { n: 0 }] = await totalQuery;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, pages);
  const rows = await db().select(columns).from(o).where(where).orderBy(...order, asc(o.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);
  return { items: rows.map((r) => ({ ...present(r, now), recommendation: profile ? recommend(r, profile) : null })), total, page, pages, sort };
}

export const getListing = cache(async (slug: string): Promise<Listing | null> => {
  const [row] = await db().select(columns).from(o).where(and(eq(o.slug, slug), isPublic)).limit(1);
  return row ? present(row) : null;
});

export const getProvenance = (opportunityId: string) =>
  db().select({ name: sources.name, method: sources.retrievalMethod, type: sources.sourceType, isOfficial: sources.isOfficial, sourceUrl: opportunitySources.sourceUrl, firstSeenAt: opportunitySources.firstSeenAt, lastSeenAt: opportunitySources.lastSeenAt, missingSince: opportunitySources.missingSince, lastSyncAt: sources.lastSuccessfulSyncAt })
    .from(opportunitySources).innerJoin(sources, eq(sources.id, opportunitySources.sourceId)).where(eq(opportunitySources.opportunityId, opportunityId)).orderBy(desc(sources.isOfficial));

/** Up to four current listings of the same type, closest first by field, shared skills and country. */
export async function similarListings(l: Listing): Promise<Listing[]> {
  const now = new Date();
  const rows = await db().select(columns).from(o).where(and(isPublic, notOver, eq(o.category, l.category), ne(o.id, l.id))).orderBy(sql`${deadlineOrder} asc nulls last`, desc(o.firstDiscoveredAt), asc(o.id)).limit(500);
  const mine = new Set(l.skills);
  const closeness = (r: Opportunity) => (r.subcategory === l.subcategory ? 6 : 0) + r.skills.filter((s) => mine.has(s)).length + (r.countries.some((c) => l.countries.includes(c)) ? 3 : 0) + (r.organization === l.organization ? -2 : 0);
  // One row per title and company, so the same role posted in five cities does not fill the list.
  const seen = new Set([`${l.organization}|${l.title}`]);
  return rows.map((r) => ({ r: r as Opportunity, score: closeness(r as Opportunity) })).sort((a, b) => b.score - a.score)
    .filter(({ r }) => !seen.has(`${r.organization}|${r.title}`) && !!seen.add(`${r.organization}|${r.title}`)).slice(0, 4).map(({ r }) => present(r, now));
}

/** Every current listing with a deadline, start or opening date in or beside one month (YYYY-MM). */
export async function datedListings(month: string): Promise<Listing[]> {
  const now = new Date();
  const first = `${month}-01`;
  // A day either side, because an exact deadline can fall in another month in the reader's timezone.
  const within = (column: typeof o.deadlineOn | typeof o.eventStart | typeof o.opensOn) => sql`${column} between (${first}::date - 1) and (${first}::date + interval '1 month')`;
  const rows = await db().select(columns).from(o).where(and(isPublic, notOver, sql`(${within(o.deadlineOn)} or ${within(o.eventStart)} or ${within(o.opensOn)})`)).orderBy(sql`${deadlineOrder} asc nulls last`, asc(o.id)).limit(1000);
  return rows.map((r) => present(r, now));
}

export const listCategories = cache(() => db().select().from(categories).orderBy(asc(categories.position)));

/** Everything the homepage shows. Counts come from the database; nothing is rounded up. */
export async function homeData(profile: Profile | null) {
  const now = new Date();
  const pick = (where: SQL | undefined, order: SQL[], n: number) => db().select(columns).from(o).where(and(isPublic, notOver, where)).orderBy(...order, asc(o.id)).limit(n).then((r) => r.map((x) => present(x, now)));
  const byDeadline = [sql`${deadlineOrder} asc nulls last`];
  const [closing, recent, perCategory, freshness, plotted, all] = await Promise.all([
    pick(closingWithin(14), byDeadline, 6),
    pick(eq(o.verificationStatus, 'verified'), [desc(o.lastVerifiedAt), desc(o.firstDiscoveredAt)], 5),
    db().select({ category: o.category, n: count() }).from(o).where(and(isPublic, notOver)).groupBy(o.category),
    db().select({ total: count(), healthy: sql<number>`count(*) filter (where ${sources.healthStatus} = 'healthy')::int`, last: sql<Date | null>`max(${sources.lastSuccessfulSyncAt})`.mapWith((v) => (v ? new Date(v) : null)) }).from(sources).where(eq(sources.enabled, true)),
    pick(sql`${o.expiresAt} is not null and ${o.expiresAt} < now() + interval '120 days'`, [asc(o.expiresAt)], 40),
    profile ? db().select(columns).from(o).where(and(isPublic, notOver)).limit(2000) : Promise.resolve([]),
  ]);
  const recommended = profile
    ? all.map((r) => ({ ...present(r, now), recommendation: recommend(r, profile) })).filter((r) => r.recommendation.score > 0 && r.recommendation.eligibility.verdict !== 'not_eligible').sort((a, b) => b.recommendation.score - a.recommendation.score).slice(0, 5)
    : [];
  return { closing, recent, plotted, recommended, counts: Object.fromEntries(perCategory.map((r) => [r.category, r.n])) as Record<string, number>, freshness: freshness[0]! };
}

export const listSources = () => db().select().from(sources).orderBy(desc(sources.isOfficial), asc(sources.name));
export const allSlugs = () => db().select({ slug: o.slug, updatedAt: o.updatedAt }).from(o).where(and(isPublic, notOver)).limit(5000);
