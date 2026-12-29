import { createHash } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNull, lt, ne, notInArray, sql } from 'drizzle-orm';
import { db, type Transaction } from '@/db/client';
import {
  categories, duplicateCandidates, opportunities, opportunitySources, sources, syncRuns, type NewOpportunity, type Opportunity, type Source, type SyncEvent, type SyncRun,
} from '@/db/schema';
import { computeExpiry, isIsoDate } from '@/lib/dates';
import { log } from '@/lib/log';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, countryName, SUBCATEGORIES } from '@/lib/taxonomy';
import { canonicalizeUrl, safeHttpUrl } from '@/lib/url';
import { CITY_ALIASES, shortNamesFor } from '@/lib/aliases';
import { replanReminders } from '@/server/maintenance';
import { ADAPTERS } from './adapters';
import { compareListings } from './dedupe';
import { mergeInto } from './merge';
import { SOURCES } from './sources';
import { LiveTransport } from './transport';
import type { NormalizedOpportunity, SourceDefinition, Transport } from './types';

const RUN_TIMEOUT_MINUTES = 10;
const MAX_BACKOFF_MINUTES = 7 * 24 * 60;

/* ---------- Registry ---------- */

/** Writes source definitions and category labels. Operator choices (enabled, renamed) are kept. */
export async function registerCatalogue(definitions: SourceDefinition[] = SOURCES) {
  await db().insert(categories).values(CATEGORY_SLUGS.map((slug, position) => ({ slug, position, name: CATEGORY_DEFAULTS[slug].name, plural: CATEGORY_DEFAULTS[slug].plural, description: CATEGORY_DEFAULTS[slug].description }))).onConflictDoNothing();
  for (const d of definitions) {
    const values = {
      name: d.name, domain: new URL(d.homepage).hostname, homepage: d.homepage, sourceType: d.sourceType, isOfficial: d.isOfficial, retrievalMethod: d.retrievalMethod, adapter: d.adapter,
      config: d.config, permissionNote: d.retired ? `${d.permissionNote} ${d.retired}` : d.permissionNote, documentationUrl: d.documentationUrl, syncIntervalMinutes: d.syncIntervalMinutes, staleAfterHours: d.staleAfterHours,
    };
    await db().insert(sources).values({ id: d.id, enabled: !d.manual && !d.retired, ...values }).onConflictDoUpdate({ target: sources.id, set: d.retired ? { ...values, enabled: false } : values });
  }
}

/* ---------- Validation and mapping ---------- */

/** Final checks that apply to every source. Returns the reason a record is unusable, or null. */
export function rejectReason(o: NormalizedOpportunity): string | null {
  if (o.title.length < 3 || o.title.length > 300) return 'Title is missing or unreasonably long';
  if (!o.organization.trim()) return 'Organization is missing';
  if (!safeHttpUrl(o.officialUrl) || !safeHttpUrl(o.sourceUrl)) return 'Official link is missing or unsafe';
  if (o.applicationUrl && !safeHttpUrl(o.applicationUrl)) return 'Application link is unsafe';
  for (const d of [o.deadlineOn, o.opensOn, o.eventStart, o.eventEnd]) if (d && !isIsoDate(d)) return `Impossible date: ${d}`;
  if (o.eventStart && o.eventEnd && o.eventEnd < o.eventStart) return 'Event ends before it starts';
  if (o.opensOn && o.deadlineOn && o.deadlineOn < o.opensOn) return 'Deadline is before applications open';
  if (o.deadlineKind === 'exact' && !o.deadlineAt) return 'Exact deadline without a time';
  return null;
}

const ALIASES: Record<string, string> = { ai_ml: 'AI ML AIML artificial intelligence machine learning', data: 'data science analytics', software: 'software engineering SDE developer', security: 'cybersecurity cyber security infosec', web_mobile: 'web development frontend front end android ios', open_source: 'open source oss' };

export function searchTextFor(o: Pick<NormalizedOpportunity, 'category' | 'subcategory' | 'skills' | 'themes' | 'city' | 'region' | 'countries' | 'locationText' | 'participationMode'>): string {
  const category = CATEGORY_DEFAULTS[o.category];
  return [category.name, category.plural, o.category === 'internship' ? 'intern' : null, SUBCATEGORIES[o.subcategory], ALIASES[o.subcategory], ...o.skills, ...o.skills.flatMap(shortNamesFor), ...o.themes, o.city, o.city ? CITY_ALIASES[o.city] : null, o.region, o.locationText, ...o.countries.map(countryName), o.participationMode === 'remote' ? 'remote' : null]
    .filter(Boolean).join(' ');
}

function toRow(o: NormalizedOpportunity, staleAfterHours: number): Omit<NewOpportunity, 'slug'> {
  const { externalId: _e, sourceUrl: _s, sourceUpdatedAt: _u, verifiedAt, ...facts } = o;
  return {
    ...facts, officialUrl: safeHttpUrl(o.officialUrl)!, applicationUrl: safeHttpUrl(o.applicationUrl), canonicalUrl: canonicalizeUrl(o.officialUrl), staleAfterHours,
    expiresAt: computeExpiry(o), searchText: searchTextFor(o), lastVerifiedAt: o.verificationStatus === 'verified' ? verifiedAt : null,
  };
}

/** Fields worked out from other fields. Recomputed from the row as it will be stored, so a locked correction counts. */
export const derivedFrom = (row: Opportunity) => ({ canonicalUrl: canonicalizeUrl(row.officialUrl), expiresAt: computeExpiry(row), searchText: searchTextFor(row as unknown as NormalizedOpportunity) });

/** Raised when the rules that derive stored fields change, so the next sync rewrites them. */
const RULES_VERSION = 3;

/** Fingerprint of the facts, ignoring when they were read. */
export function contentHash(o: NormalizedOpportunity): string {
  const { verifiedAt: _v, sourceUpdatedAt: _u, ...facts } = o;
  return createHash('sha256').update(JSON.stringify({ rules: RULES_VERSION, ...facts })).digest('hex');
}

export function slugify(title: string, organization: string, key: string): string {
  const base = `${title} ${organization}`.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
  return `${base || 'opportunity'}-${createHash('sha256').update(key).digest('hex').slice(0, 7)}`;
}

/* ---------- Persistence ---------- */

type Tally = Pick<SyncRun, 'created' | 'updated' | 'unchanged' | 'merged' | 'rejected' | 'closed'>;

const withoutLocked = (row: Partial<NewOpportunity>, locked: string[]) => Object.fromEntries(Object.entries(row).filter(([k]) => !locked.includes(k))) as Partial<NewOpportunity>;

async function storeItem(tx: Transaction, source: Source, o: NormalizedOpportunity, now: Date, tally: Tally, note: (level: SyncEvent['level'], message: string) => void) {
  const hash = contentHash(o);
  const row = toRow(o, source.staleAfterHours);
  const [known] = await tx.select({ link: opportunitySources, opportunity: opportunities }).from(opportunitySources)
    .innerJoin(opportunities, eq(opportunities.id, opportunitySources.opportunityId))
    .where(and(eq(opportunitySources.sourceId, source.id), eq(opportunitySources.externalId, o.externalId))).limit(1);

  if (known) {
    const { link, opportunity } = known;
    await tx.update(opportunitySources).set({ contentHash: hash, sourceUrl: o.sourceUrl, sourceUpdatedAt: o.sourceUpdatedAt, lastSeenAt: now, missingSince: null }).where(eq(opportunitySources.id, link.id));
    const reopened = opportunity.closedReason === 'removed_from_source' ? { closedAt: null, closedReason: null } : {};
    const fresher = opportunity.lastVerifiedAt && opportunity.lastVerifiedAt > o.verifiedAt ? opportunity.lastVerifiedAt : o.verifiedAt;
    const primary = source.isOfficial || (await isOnlySource(tx, opportunity.id, source.id));

    if (link.contentHash === hash) {
      // Seeing identical facts again is a fresh check of them.
      const seen = primary && opportunity.verificationStatus === 'verified' && o.verificationStatus === 'verified' ? { lastVerifiedAt: fresher } : {};
      if (Object.keys({ ...reopened, ...seen }).length) await tx.update(opportunities).set({ ...reopened, ...seen }).where(eq(opportunities.id, opportunity.id));
      if (reopened.closedAt === null) await replanReminders(tx, { opportunityId: opportunity.id }, now);
      tally.unchanged++;
      return;
    }
    const patch = primary
      ? { ...withoutLocked(row, opportunity.lockedFields), ...(opportunity.verificationStatus === 'rejected' ? { verificationStatus: 'rejected' } : {}), lastVerifiedAt: o.verificationStatus === 'verified' ? fresher : opportunity.lastVerifiedAt }
      : mergeInto(opportunity, row as Partial<Opportunity>, source.id, now);
    if (primary && opportunity.conflicts.length) {
      // An open disagreement survives an update unless the new facts settle it.
      const open = opportunity.conflicts.filter((c) => (row as Record<string, unknown>)[c.field] !== c.other);
      patch.conflicts = open;
      if (open.length) patch.verificationStatus = opportunity.verificationStatus;
    }
    await tx.update(opportunities).set({ ...patch, ...derivedFrom({ ...opportunity, ...patch } as Opportunity), ...reopened, updatedAt: now }).where(eq(opportunities.id, opportunity.id));
    await replanReminders(tx, { opportunityId: opportunity.id }, now);
    tally.updated++;
    return;
  }

  const link = { sourceId: source.id, externalId: o.externalId, sourceUrl: o.sourceUrl, contentHash: hash, sourceUpdatedAt: o.sourceUpdatedAt, firstSeenAt: now, lastSeenAt: now };
  const near = await tx.select().from(opportunities).where(and(eq(opportunities.category, o.category), ne(opportunities.verificationStatus, 'rejected')));
  const fromHere = new Set((await tx.select({ id: opportunitySources.opportunityId }).from(opportunitySources).where(eq(opportunitySources.sourceId, source.id))).map((r) => r.id));
  const scored = near.map((c) => ({ candidate: c, match: compareListings({ ...o }, c) })).filter((x) => x.match.score >= 0.7)
    // One employer's "Operations Intern" and "Strategy Intern" share most words and are different jobs.
    .filter((x) => !fromHere.has(x.candidate.id) || x.match.reasons.includes('Same title')).sort((a, b) => b.match.score - a.match.score);

  // Two entries inside one source are separate by that source's own account, so they are never merged automatically.
  const twin = scored.find((x) => x.match.certain && !fromHere.has(x.candidate.id));
  if (twin) {
    const base = twin.candidate;
    const [official] = await tx.select({ id: sources.id }).from(opportunitySources).innerJoin(sources, eq(sources.id, opportunitySources.sourceId)).where(and(eq(opportunitySources.opportunityId, base.id), eq(sources.isOfficial, true))).limit(1);
    let patch: Partial<NewOpportunity>;
    if (source.isOfficial && !official) {
      // The first official source replaces an aggregator's version of the facts, which then only fills gaps.
      const upgraded = { ...base, ...withoutLocked(row, base.lockedFields) } as Opportunity;
      patch = { ...withoutLocked(row, base.lockedFields), ...mergeInto(upgraded, base, 'previous', now), conflicts: [] };
    } else patch = mergeInto(base, row as Partial<Opportunity>, source.id, now);
    await tx.update(opportunities).set({ ...patch, ...derivedFrom({ ...base, ...patch } as Opportunity), updatedAt: now }).where(eq(opportunities.id, base.id));
    await replanReminders(tx, { opportunityId: base.id }, now);
    await tx.insert(opportunitySources).values({ opportunityId: base.id, ...link });
    tally.merged++;
    note('info', `Merged "${o.title}" into an existing listing: ${twin.match.reasons.join(', ').toLowerCase()}`);
    return;
  }

  const [inserted] = await tx.insert(opportunities).values({ ...row, slug: slugify(o.title, o.organization, `${source.id}:${o.externalId}`), firstDiscoveredAt: now, createdAt: now, updatedAt: now }).returning({ id: opportunities.id });
  await tx.insert(opportunitySources).values({ opportunityId: inserted!.id, ...link });
  tally.created++;
  for (const { candidate, match } of scored.slice(0, 3)) {
    const [leftId, rightId] = [inserted!.id, candidate.id].sort() as [string, string];
    await tx.insert(duplicateCandidates).values({ leftId, rightId, score: match.score.toFixed(3), reasons: match.reasons }).onConflictDoNothing();
  }
}

async function isOnlySource(tx: Transaction, opportunityId: string, sourceId: string) {
  const [other] = await tx.select({ id: opportunitySources.id }).from(opportunitySources).where(and(eq(opportunitySources.opportunityId, opportunityId), ne(opportunitySources.sourceId, sourceId))).limit(1);
  return !other;
}

/**
 * Closes listings that a healthy response no longer contains. A response that suddenly loses most of
 * its records is treated as a fault, not as news that everything closed.
 */
async function closeMissing(tx: Transaction, source: Source, seen: string[], now: Date, tally: Tally, note: (level: SyncEvent['level'], message: string) => void): Promise<boolean> {
  const active = await tx.select({ id: opportunitySources.id, externalId: opportunitySources.externalId, opportunityId: opportunitySources.opportunityId }).from(opportunitySources)
    .innerJoin(opportunities, eq(opportunities.id, opportunitySources.opportunityId))
    .where(and(eq(opportunitySources.sourceId, source.id), isNull(opportunitySources.missingSince), isNull(opportunities.closedAt), sql`(${opportunities.expiresAt} is null or ${opportunities.expiresAt} > ${now.toISOString()})`));
  const gone = active.filter((a) => !seen.includes(a.externalId));
  if (!gone.length) return true;
  if (active.length >= 5 && gone.length / active.length > 0.6) {
    note('warn', `${gone.length} of ${active.length} listings vanished at once. Nothing was closed; check the source.`);
    return false;
  }
  await tx.update(opportunitySources).set({ missingSince: now }).where(inArray(opportunitySources.id, gone.map((g) => g.id)));
  for (const g of gone) {
    const [still] = await tx.select({ id: opportunitySources.id }).from(opportunitySources).where(and(eq(opportunitySources.opportunityId, g.opportunityId), isNull(opportunitySources.missingSince))).limit(1);
    if (still) continue;
    await tx.update(opportunities).set({ closedAt: now, closedReason: 'removed_from_source', updatedAt: now }).where(eq(opportunities.id, g.opportunityId));
    tally.closed++;
  }
  return true;
}

/* ---------- Running ---------- */

export type SyncOptions = { trigger: 'schedule' | 'manual' | 'cli'; transport?: Transport; now?: Date };

export async function syncSource(sourceId: string, options: SyncOptions): Promise<SyncRun> {
  const now = options.now ?? new Date();
  const [source] = await db().select().from(sources).where(eq(sources.id, sourceId));
  if (!source) throw new Error(`Unknown source: ${sourceId}`);
  if (!source.enabled) throw new Error(`${source.name} is disabled`);
  const adapter = ADAPTERS[source.adapter];
  if (!adapter) throw new Error(`No adapter named ${source.adapter}`);
  const transport = options.transport ?? new LiveTransport();

  // One run per source at a time. A run older than the limit is assumed to have crashed.
  const run = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sync:${sourceId}`}))`);
    const cutoff = new Date(now.getTime() - RUN_TIMEOUT_MINUTES * 60_000);
    const [busy] = await tx.select({ id: syncRuns.id }).from(syncRuns).where(and(eq(syncRuns.sourceId, sourceId), eq(syncRuns.status, 'running'), gt(syncRuns.startedAt, cutoff))).limit(1);
    if (busy) throw new Error(`${source.name} is already syncing`);
    await tx.update(syncRuns).set({ status: 'failed', finishedAt: now, error: 'Run did not finish' }).where(and(eq(syncRuns.sourceId, sourceId), eq(syncRuns.status, 'running'), lt(syncRuns.startedAt, cutoff)));
    const [created] = await tx.insert(syncRuns).values({ sourceId, trigger: options.trigger, transport: source.adapter === 'registry' ? 'file' : transport.kind, startedAt: now, status: 'running' }).returning();
    return created!;
  });

  const events: SyncEvent[] = [];
  const note = (level: SyncEvent['level'], message: string) => { if (events.length < 100) events.push({ level, message, at: new Date().toISOString() }); };
  const tally: Tally = { created: 0, updated: 0, unchanged: 0, merged: 0, rejected: 0, closed: 0 };

  try {
    const result = await adapter.run(source, transport, now);
    for (const r of result.rejected) { tally.rejected++; note('warn', `Skipped ${r.externalId}: ${r.reason}`); }
    const usable = result.items.filter((o) => {
      const reason = rejectReason(o);
      if (reason) { tally.rejected++; note('warn', `Skipped ${o.externalId}: ${reason}`); }
      return !reason;
    });
    const complete = await db().transaction(async (tx) => {
      // Serializes writers so two sources cannot insert the same opportunity at once.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('catalogue-write'))`);
      for (const item of usable) await storeItem(tx, source, item, now, tally, note);
      // A record skipped as unusable is still in the feed, so it must not be read as closed.
      return closeMissing(tx, source, [...result.items, ...result.rejected].map((i) => i.externalId), now, tally, note);
    });
    const status = complete && tally.rejected === 0 ? 'success' : 'partial';
    const [finished] = await db().update(syncRuns).set({ ...tally, status, finishedAt: new Date(), httpRequests: transport.requests, received: result.received, relevant: result.items.length, events }).where(eq(syncRuns.id, run.id)).returning();
    await db().update(sources).set({
      lastSyncAt: now, lastSuccessfulSyncAt: now, nextSyncAt: new Date(now.getTime() + source.syncIntervalMinutes * 60_000), consecutiveFailures: 0, healthStatus: status === 'success' ? 'healthy' : 'degraded', lastError: null,
    }).where(eq(sources.id, sourceId));
    log('info', 'sync.finished', { source: sourceId, transport: transport.kind, status, received: result.received, relevant: result.items.length, ...tally });
    return finished!;
  } catch (error) {
    // A failure changes nothing about stored listings. They age into "needs re-checking" on their own.
    const message = error instanceof Error ? error.message : String(error);
    const failures = source.consecutiveFailures + 1;
    const delay = Math.min(source.syncIntervalMinutes * 2 ** Math.min(failures, 5), MAX_BACKOFF_MINUTES);
    note('error', message);
    const [failed] = await db().update(syncRuns).set({ status: 'failed', finishedAt: new Date(), httpRequests: transport.requests, error: message.slice(0, 500), events }).where(eq(syncRuns.id, run.id)).returning();
    await db().update(sources).set({ lastSyncAt: now, nextSyncAt: new Date(now.getTime() + delay * 60_000), consecutiveFailures: failures, healthStatus: failures >= 3 ? 'failing' : 'degraded', lastError: message.slice(0, 500) }).where(eq(sources.id, sourceId));
    log('error', 'sync.failed', { source: sourceId, error: message, failures });
    return failed!;
  }
}

/** Runs sources whose schedule says they are due, oldest first, until the time budget is used. */
export async function syncDue(options: SyncOptions & { budgetMs?: number }): Promise<SyncRun[]> {
  const now = options.now ?? new Date();
  const due = await db().select({ id: sources.id }).from(sources).where(and(eq(sources.enabled, true), sql`(${sources.nextSyncAt} is null or ${sources.nextSyncAt} <= ${now.toISOString()})`)).orderBy(sql`${sources.nextSyncAt} asc nulls first`);
  const started = Date.now();
  const runs: SyncRun[] = [];
  for (const { id } of due) {
    if (options.budgetMs && Date.now() - started > options.budgetMs) break;
    try {
      runs.push(await syncSource(id, options));
    } catch (error) {
      log('warn', 'sync.skipped', { source: id, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return runs;
}

/** Keeps the log table from growing forever: the newest 60 runs per source are kept. */
export async function pruneSyncRuns() {
  const all = await db().select({ id: sources.id }).from(sources);
  for (const { id } of all) {
    const keep = await db().select({ id: syncRuns.id }).from(syncRuns).where(eq(syncRuns.sourceId, id)).orderBy(desc(syncRuns.startedAt)).limit(60);
    if (keep.length === 60) await db().delete(syncRuns).where(and(eq(syncRuns.sourceId, id), notInArray(syncRuns.id, keep.map((k) => k.id))));
  }
}
