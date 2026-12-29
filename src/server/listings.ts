import 'server-only';
import { and, asc, count, desc, eq, getTableColumns, gt, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { cache } from 'react';
import type { SearchQuery } from '@/contracts';
import { db } from '@/db/client';
import { categories, oldSlugs, opportunities, opportunitySources, sources, type Opportunity, type Profile } from '@/db/schema';
import { countryCode } from '@/ingest/extract';
import { placeKey, skillKey } from '@/lib/aliases';
import { availabilityOf } from '@/lib/dates';
import { understand, type Understood } from '@/lib/query';
import { closestWord } from '@/lib/spelling';
import { recommend, type Recommendation } from '@/lib/recommend';
import { COUNTRIES, type Availability, type Verification } from '@/lib/taxonomy';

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

/** A pattern for whole words. PostgreSQL reads \m and \M as the start and end of a word. */
const literal = (s: string) => s.replace(/[^\p{L}\p{N}\s]/gu, '\\$&');

/** "Java" is not JavaScript and "C" is not C++, so a skill has to match a whole name or whole words of one. */
const hasSkill = (skill: string) => sql`exists (select 1 from unnest(${o.skills}) s where s ~* ${`(^|[^[:alnum:]])${literal(skillKey(skill))}($|[^[:alnum:]+#])`})`;

/** "US" is not in "Australia". Longer entries may be the start of a word, so that typing "Beng" is enough. */
function inPlace(place: string): SQL | undefined {
  return and(...place.split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
    const code = countryCode(part);
    if (code) return sql`${code} = any(${o.countries})`;
    const long = part.length >= 4;
    const named = long ? Object.entries(COUNTRIES).filter(([, name]) => name.toLowerCase().startsWith(part.toLowerCase())).map(([c]) => c) : [];
    const patterns = [...new Set([part.toLowerCase(), placeKey(part)])].map((x) => `\\m${literal(x)}${long ? '' : '\\M'}`);
    return or(...patterns.map((x) => sql`concat_ws(' | ', ${o.locationText}, ${o.city}, ${o.region}) ~* ${x}`), ...named.map((c) => sql`${c} = any(${o.countries})`));
  }));
}

/** What a search box entry asks for. `words` can replace the text, for a corrected or partial search. */
function textConditions(q: Understood, words = q.text, any = false): SQL[] {
  const c: SQL[] = [];
  if (any) c.push(sql`${o.search} @@ ${tsQuery(words)}`);
  else if (words) c.push(sql`(${o.search} @@ ${tsQuery(words)} or ${o.title} ilike ${likeText(words)} or ${o.organization} ilike ${likeText(words)})`);
  if (q.mode) c.push(eq(o.participationMode, q.mode));
  if (q.paid) c.push(eq(o.compensationType, 'paid'));
  for (const skill of q.skills) c.push(sql`(${skill} = any(${o.skills}) or ${o.title} ilike ${likeText(skill)})`);
  return c;
}

function filterConditions(f: SearchQuery): SQL[] {
  const c: SQL[] = [isPublic];
  if (!f.past) c.push(notOver);
  if (f.category.length) c.push(inArray(o.category, f.category));
  if (f.field.length) c.push(inArray(o.subcategory, f.field));
  if (f.mode.length) c.push(inArray(o.participationMode, f.mode));
  if (f.region === 'india') c.push(sql`'IN' = any(${o.countries})`);
  if (f.region === 'international') c.push(sql`(cardinality(${o.countries}) > 0 and exists (select 1 from unnest(${o.countries}) x where x <> 'IN'))`);
  if (f.region === 'open_to_india') c.push(sql`(${o.eligibilityScope} = 'global' or (${o.eligibilityScope} = 'global_except' and not 'IN' = any(${o.excludedCountries})) or (${o.eligibilityScope} = 'countries' and 'IN' = any(${o.eligibilityCountries})))`);
  if (f.place) { const where = inPlace(f.place); if (where) c.push(where); }
  if (f.skill) c.push(hasSkill(f.skill));
  if (f.free) c.push(eq(o.feeStatus, 'free'));
  if (f.paid) c.push(eq(o.compensationType, 'paid'));
  if (f.closing) c.push(closingWithin(7));
  if (f.beginner) c.push(eq(o.beginnerFriendly, true));
  if (f.verified) c.push(sql`(${o.verificationStatus} = 'verified' and ${o.lastVerifiedAt} > now() - make_interval(hours => ${o.staleAfterHours}))`);
  return c;
}

/** Why the results are not exactly what was typed. Always shown, so a changed search is never a surprise. */
export type SearchNotice = { kind: 'corrected'; to: string } | { kind: 'partial' };
/** Words that fit nearly every listing, and so say nothing when only some of the words can match. */
const COMMON = new Set(['intern', 'interns', 'internship', 'internships', 'job', 'jobs', 'role', 'roles', 'opportunity', 'opportunities', 'program', 'programs', 'student', 'students', 'india']);

/** Every word used in titles, companies, skills and tags of current listings, most common first. */
async function vocabulary(): Promise<string[]> {
  const rows = await db().execute<{ word: string }>(sql`
    select word from (select regexp_split_to_table(lower(concat_ws(' ', ${o.title}, ${o.organization}, ${o.searchText})), '[^[:alnum:]+#.]+') as word from ${o} where ${isPublic} and ${notOver}) w
    where length(word) >= 4 group by word order by count(*) desc, word limit 5000`);
  return rows.rows.map((r) => r.word);
}

/** The text part of a search. If nothing matches as typed, tries the likely spelling, then some of the words. */
async function resolveText(f: SearchQuery): Promise<{ where: SQL[]; words: string; any: boolean; notice: SearchNotice | null; understood: Understood }> {
  const understood = understand(f.q);
  const exact = { where: textConditions(understood), words: understood.text, any: false, notice: null, understood };
  // Quotes, "or" and a leading minus are deliberate, so those searches are left exactly as written.
  if (!understood.text || /["]|(^|\s)-|\bor\b/i.test(understood.text)) return exact;
  const filters = filterConditions(f);
  const finds = async (where: SQL[]) => (await db().select({ id: o.id }).from(o).where(and(...filters, ...where)).limit(1)).length > 0;
  if (await finds(exact.where)) return exact;

  const typed = understood.text.toLowerCase().split(/\s+/);
  const known = await vocabulary();
  const corrected = typed.map((w) => closestWord(w, known) ?? w).join(' ');
  if (corrected !== typed.join(' ')) {
    const where = textConditions(understood, corrected);
    if (await finds(where)) return { where, words: corrected, any: false, notice: { kind: 'corrected', to: corrected }, understood };
  }
  const telling = corrected.split(' ').filter((w) => !COMMON.has(w));
  if (telling.length && typed.length > 1) {
    const words = telling.join(' or ');
    const where = textConditions(understood, words, true);
    if (await finds(where)) return { where, words, any: true, notice: { kind: 'partial' }, understood };
  }
  return exact;
}

export type SearchResult = { items: (Listing & { recommendation: Recommendation | null })[]; total: number; page: number; pages: number; sort: NonNullable<SearchQuery['sort']>; notice: SearchNotice | null; read: Understood['read'] };

export async function searchListings(f: SearchQuery, profile: Profile | null): Promise<SearchResult> {
  const text = await resolveText(f);
  const { notice, words, understood: { read } } = text;
  const where = and(...filterConditions(f), ...text.where);
  const sort = f.sort ?? (f.q || profile ? 'relevance' : 'deadline');
  // Eligibility is worked out here rather than in SQL, so this filter reads every match before paging.
  const onlyEligible = f.eligible && !!profile;
  const now = new Date();

  const soonest = sql`${deadlineOrder} asc nulls last`;
  // The full title first, then the words together in a title or company, then all of them in the title in any order.
  const byText = text.any ? [sql`ts_rank(${o.search}, ${tsQuery(words)}) desc`, soonest]
    : [sql`(lower(${o.title}) = lower(${f.q})) desc`, sql`(${o.title} ilike ${likeText(words)} or ${o.organization} ilike ${likeText(words)}) desc`, sql`(to_tsvector('english', ${o.title}) @@ ${tsQuery(words)}) desc`, sql`ts_rank(${o.search}, ${tsQuery(words)}) desc`, soonest];
  const order = sort === 'newest' ? [desc(o.firstDiscoveredAt)] : sort === 'relevance' && words ? byText : [soonest, desc(o.firstDiscoveredAt)];
  // Without search words, "best match" means the profile score, which is also computed here.
  const byScore = sort === 'relevance' && !words && !!profile;
  // With search words the text decides the order, except that roles ruled out for this student come last.
  const byFit = sort === 'relevance' && !!words && !!profile;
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
    return { items: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: found.length, page, pages, sort, notice, read };
  }
  const [{ n: total } = { n: 0 }] = await db().select({ n: count() }).from(o).where(where);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, pages);
  const rows = await db().select(columns).from(o).where(where).orderBy(...order, asc(o.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);
  return { items: rows.map((r) => ({ ...present(r, now), recommendation: profile ? recommend(r, profile) : null })), total, page, pages, sort, notice, read };
}

/** How many listings found after `since` match a search exactly as written. */
export async function countListings(f: SearchQuery, profile: Profile | null, since: Date): Promise<number> {
  const where = and(...filterConditions(f), ...textConditions(understand(f.q)), gt(o.firstDiscoveredAt, since));
  if (f.eligible && profile) return (await db().select(columns).from(o).where(where).limit(2000)).filter((r) => recommend(r, profile).eligibility.verdict !== 'not_eligible').length;
  const [row] = await db().select({ n: count() }).from(o).where(where);
  return row?.n ?? 0;
}

/** A merged listing is also found by its old address. The page then sends the reader to the current one. */
export const getListing = cache(async (slug: string): Promise<Listing | null> => {
  const [row] = await db().select(columns).from(o).where(and(eq(o.slug, slug), isPublic)).limit(1);
  if (row) return present(row);
  const [moved] = await db().select(columns).from(oldSlugs).innerJoin(o, eq(o.id, oldSlugs.opportunityId)).where(and(eq(oldSlugs.slug, slug), isPublic)).limit(1);
  return moved ? present(moved) : null;
});

export const getProvenance = (opportunityId: string) =>
  db().select({ name: sources.name, method: sources.retrievalMethod, type: sources.sourceType, isOfficial: sources.isOfficial, sourceUrl: opportunitySources.sourceUrl, firstSeenAt: opportunitySources.firstSeenAt, lastSeenAt: opportunitySources.lastSeenAt, missingSince: opportunitySources.missingSince, lastSyncAt: sources.lastSuccessfulSyncAt })
    .from(opportunitySources).innerJoin(sources, eq(sources.id, opportunitySources.sourceId)).where(eq(opportunitySources.opportunityId, opportunityId)).orderBy(desc(sources.isOfficial));

/** Up to four current listings of the same type, closest first by field, shared skills and country. With a profile, roles it rules out are skipped. */
export async function similarListings(l: Listing, profile: Profile | null = null): Promise<Listing[]> {
  const now = new Date();
  const rows = await db().select(columns).from(o).where(and(isPublic, notOver, eq(o.category, l.category), ne(o.id, l.id))).orderBy(sql`${deadlineOrder} asc nulls last`, desc(o.firstDiscoveredAt), asc(o.id)).limit(500);
  const mine = new Set(l.skills);
  const closeness = (r: Opportunity) => (r.subcategory === l.subcategory ? 6 : 0) + r.skills.filter((s) => mine.has(s)).length + (r.countries.some((c) => l.countries.includes(c)) ? 3 : 0) + (r.organization === l.organization ? -2 : 0);
  // One row per title and company, so the same role posted in five cities does not fill the list.
  const seen = new Set([`${l.organization}|${l.title}`]);
  const suits = (r: Opportunity) => !profile || recommend(r, profile).eligibility.verdict !== 'not_eligible';
  return rows.map((r) => r as Opportunity).filter(suits).map((r) => ({ r, score: closeness(r) })).sort((a, b) => b.score - a.score)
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
