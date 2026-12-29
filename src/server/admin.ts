import 'server-only';
import { and, count, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import type { AdminListingRequest, adminCategoryRequest, submissionRequest } from '@/contracts';
import { db, type Transaction } from '@/db/client';
import { auditLog, categories, duplicateCandidates, oldSlugs, opportunities, opportunitySources, reports, sources, submissions, syncRuns, user, type NewOpportunity, type Opportunity } from '@/db/schema';
import { mergeInto } from '@/ingest/merge';
import { derivedFrom, searchTextFor, slugify } from '@/ingest/pipeline';
import { computeExpiry, endOfDate, zonedToInstant } from '@/lib/dates';
import type { CategorySlug } from '@/lib/taxonomy';
import { canonicalizeUrl, safeHttpUrl } from '@/lib/url';
import { ApiError } from './http';
import { replanReminders } from './maintenance';
import { notOver, present } from './listings';

const { search: _search, ...listingColumns } = getTableColumns(opportunities);

async function audit(tx: Transaction, actorId: string, action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
  await tx.insert(auditLog).values({ actorId, action, targetType, targetId, details });
}

/* ---------- Overview ---------- */

export async function adminOverview() {
  const [[listings], [duplicates], [pending], [openReports], sourceRows, failures] = await Promise.all([
    db().select({
      total: count(), active: sql<number>`count(*) filter (where ${notOver})::int`, over: sql<number>`count(*) filter (where not ${notOver})::int`,
      verified: sql<number>`count(*) filter (where ${notOver} and ${opportunities.verificationStatus} = 'verified' and ${opportunities.lastVerifiedAt} > now() - make_interval(hours => ${opportunities.staleAfterHours}))::int`,
      waiting: sql<number>`count(*) filter (where ${notOver} and (${opportunities.verificationStatus} in ('needs_verification','community_submitted') or (${opportunities.verificationStatus} = 'verified' and ${opportunities.lastVerifiedAt} <= now() - make_interval(hours => ${opportunities.staleAfterHours}))))::int`,
      noDeadline: sql<number>`count(*) filter (where ${notOver} and ${opportunities.deadlineKind} = 'not_confirmed')::int`, noEligibility: sql<number>`count(*) filter (where ${notOver} and ${opportunities.eligibilityScope} = 'unspecified')::int`,
      conflicts: sql<number>`count(*) filter (where jsonb_array_length(${opportunities.conflicts}) > 0)::int`,
    }).from(opportunities).where(sql`${opportunities.verificationStatus} <> 'rejected'`),
    db().select({ n: count() }).from(duplicateCandidates).where(eq(duplicateCandidates.status, 'open')),
    db().select({ n: count() }).from(submissions).where(eq(submissions.status, 'pending')),
    db().select({ n: count() }).from(reports).where(eq(reports.status, 'open')),
    db().select().from(sources).orderBy(sources.name),
    db().select({ run: syncRuns, sourceName: sources.name }).from(syncRuns).innerJoin(sources, eq(sources.id, syncRuns.sourceId)).where(inArray(syncRuns.status, ['failed', 'partial'])).orderBy(desc(syncRuns.startedAt)).limit(6),
  ]);
  return { listings: listings!, duplicates: duplicates!.n, submissions: pending!.n, reports: openReports!.n, sources: sourceRows, failures };
}

export async function adminListings(view: string, page: number) {
  const size = 30;
  const o = opportunities;
  const stale = sql`(${o.verificationStatus} = 'verified' and ${o.lastVerifiedAt} <= now() - make_interval(hours => ${o.staleAfterHours}))`;
  const where = {
    review: and(notOver, sql`(${o.verificationStatus} in ('needs_verification','community_submitted') or ${stale})`), conflicts: sql`jsonb_array_length(${o.conflicts}) > 0`,
    no_deadline: and(notOver, eq(o.deadlineKind, 'not_confirmed')), over: sql`not ${notOver}`, rejected: eq(o.verificationStatus, 'rejected'), all: undefined,
  }[view];
  const [{ n } = { n: 0 }] = await db().select({ n: count() }).from(o).where(where);
  const rows = await db().select(listingColumns).from(o).where(where).orderBy(desc(o.updatedAt), o.id).limit(size).offset((page - 1) * size);
  return { rows: rows.map((r) => present(r)), total: n, pages: Math.max(1, Math.ceil(n / size)) };
}

export async function adminListing(id: string) {
  const [row] = await db().select(listingColumns).from(opportunities).where(eq(opportunities.id, id));
  return row ? present(row) : null;
}

/* ---------- Listings ---------- */

export async function changeListing(actorId: string, id: string, request: AdminListingRequest) {
  await db().transaction(async (tx) => {
    const [current] = await tx.select().from(opportunities).where(eq(opportunities.id, id)).for('update');
    if (!current) throw new ApiError(404, 'That listing was not found.');
    const now = new Date();
    const set: Partial<NewOpportunity> = { updatedAt: now };
    const lock = new Set(current.lockedFields);
    const details: Record<string, unknown> = {};

    switch (request.action) {
      case 'verify':
        Object.assign(set, { verificationStatus: 'verified', verificationMethod: 'An administrator checked the official page', verificationNote: request.note, lastVerifiedAt: now, conflicts: [] });
        break;
      case 'needs_verification':
        Object.assign(set, { verificationStatus: 'needs_verification', verificationNote: request.note });
        break;
      case 'reject':
        Object.assign(set, { verificationStatus: 'rejected', verificationNote: request.note });
        break;
      case 'close':
        Object.assign(set, { closedAt: now, closedReason: 'closed_by_admin' });
        break;
      case 'reopen':
        Object.assign(set, { closedAt: null, closedReason: null, ...(current.verificationStatus === 'rejected' ? { verificationStatus: 'needs_verification' } : {}) });
        break;
      case 'edit': {
        const { deadline, ...plain } = request.fields;
        Object.assign(set, plain);
        for (const key of Object.keys(plain)) lock.add(key);
        if (deadline) {
          const at = deadline.kind === 'exact' ? zonedToInstant(deadline.date, deadline.time, deadline.timezone) : null;
          Object.assign(set, { deadlineKind: deadline.kind, deadlineAt: at, deadlineOn: 'date' in deadline ? deadline.date : null, deadlineTimezone: deadline.kind === 'exact' ? deadline.timezone : null, deadlineNote: null });
          for (const key of ['deadlineKind', 'deadlineAt', 'deadlineOn', 'deadlineTimezone', 'deadlineNote', 'expiresAt']) lock.add(key);
        }
        const merged = { ...current, ...set } as Opportunity;
        Object.assign(set, derivedFrom(merged));
        for (const key of [...Object.keys(plain), ...(deadline ? ['deadlineOn', 'deadlineKind'] : [])]) details[key] = { from: (current as Record<string, unknown>)[key] ?? null, to: (merged as Record<string, unknown>)[key] ?? null };
        break;
      }
    }
    if ('note' in request && request.note) details.note = request.note;
    if (request.action === 'verify' || request.action === 'needs_verification') lock.add('verificationStatus').add('verificationMethod').add('verificationNote').add('lastVerifiedAt');
    await tx.update(opportunities).set({ ...set, lockedFields: [...lock] }).where(eq(opportunities.id, id));
    if (request.action !== 'close' && request.action !== 'reject') await replanReminders(tx, { opportunityId: id }, now);
    await audit(tx, actorId, `listing.${request.action}`, 'listing', id, details);
  });
}

/* ---------- Duplicates ---------- */

export async function openDuplicates() {
  const left = alias(opportunities, 'left_o');
  const right = alias(opportunities, 'right_o');
  const pick = (t: typeof left | typeof right) => ({ id: t.id, title: t.title, organization: t.organization, slug: t.slug, locationText: t.locationText, deadlineOn: t.deadlineOn, eventStart: t.eventStart, officialUrl: t.officialUrl });
  return db().select({ id: duplicateCandidates.id, score: duplicateCandidates.score, reasons: duplicateCandidates.reasons, left: pick(left), right: pick(right) }).from(duplicateCandidates)
    .innerJoin(left, eq(left.id, duplicateCandidates.leftId)).innerJoin(right, eq(right.id, duplicateCandidates.rightId)).where(eq(duplicateCandidates.status, 'open')).orderBy(desc(duplicateCandidates.score)).limit(50);
}

export async function resolveDuplicate(actorId: string, id: string, decision: { action: 'distinct' } | { action: 'merge'; keepId: string }) {
  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('catalogue-write'))`);
    const [pair] = await tx.select().from(duplicateCandidates).where(and(eq(duplicateCandidates.id, id), eq(duplicateCandidates.status, 'open')));
    if (!pair) throw new ApiError(404, 'That pair was already handled.');
    if (decision.action === 'distinct') {
      await tx.update(duplicateCandidates).set({ status: 'distinct' }).where(eq(duplicateCandidates.id, id));
      await audit(tx, actorId, 'duplicate.distinct', 'duplicate', id);
      return;
    }
    if (![pair.leftId, pair.rightId].includes(decision.keepId)) throw new ApiError(400, 'Choose one of the two listings to keep.');
    const dropId = decision.keepId === pair.leftId ? pair.rightId : pair.leftId;
    const rows = await tx.select().from(opportunities).where(inArray(opportunities.id, [decision.keepId, dropId]));
    const keep = rows.find((r) => r.id === decision.keepId)!;
    const drop = rows.find((r) => r.id === dropId)!;
    // Students' notes must survive. If someone tracks both listings, a person has to decide.
    const both = await tx.execute<{ n: number }>(sql`select count(*)::int as n from applications a join applications b on a.user_id = b.user_id where a.opportunity_id = ${keep.id} and b.opportunity_id = ${drop.id}`);
    if (both.rows[0]!.n > 0) throw new ApiError(409, 'Some students track both listings separately. Merging would delete their notes, so keep them apart.');

    const patch = mergeInto(keep, drop, 'manual merge', new Date());
    await tx.update(opportunities).set({ ...patch, ...derivedFrom({ ...keep, ...patch } as Opportunity), updatedAt: new Date() }).where(eq(opportunities.id, keep.id));
    await tx.update(opportunitySources).set({ opportunityId: keep.id }).where(eq(opportunitySources.opportunityId, drop.id));
    await tx.execute(sql`update applications set opportunity_id = ${keep.id} where opportunity_id = ${drop.id}`);
    await tx.execute(sql`insert into saved_opportunities (user_id, opportunity_id, saved_at) select user_id, ${keep.id}, saved_at from saved_opportunities where opportunity_id = ${drop.id} on conflict do nothing`);
    await tx.execute(sql`update notifications n set opportunity_id = ${keep.id} where opportunity_id = ${drop.id} and not exists (select 1 from notifications k where k.user_id = n.user_id and k.opportunity_id = ${keep.id} and k.kind = n.kind and k.hours_before = n.hours_before and k.channel = n.channel)`);
    await tx.update(reports).set({ opportunityId: keep.id }).where(eq(reports.opportunityId, drop.id));
    await tx.update(oldSlugs).set({ opportunityId: keep.id }).where(eq(oldSlugs.opportunityId, drop.id));
    await tx.insert(oldSlugs).values({ slug: drop.slug, opportunityId: keep.id }).onConflictDoNothing();
    await tx.delete(opportunities).where(eq(opportunities.id, drop.id));
    await replanReminders(tx, { opportunityId: keep.id });
    await audit(tx, actorId, 'duplicate.merge', 'listing', keep.id, { removed: { id: drop.id, title: drop.title, officialUrl: drop.officialUrl } });
  });
}

/* ---------- Submissions and reports ---------- */

export async function createSubmission(userId: string, input: z.infer<typeof submissionRequest>) {
  const url = canonicalizeUrl(input.officialUrl);
  const [known] = await db().select({ slug: opportunities.slug }).from(opportunities).where(and(eq(opportunities.canonicalUrl, url), sql`${opportunities.verificationStatus} <> 'rejected'`)).limit(1);
  if (known) throw new ApiError(409, 'That page is already listed. Search for it in the explorer.');
  if (input.deadlineOn && endOfDate(input.deadlineOn, null) <= new Date()) throw new ApiError(400, 'That deadline has already passed.');
  const waiting = await db().select({ officialUrl: submissions.officialUrl }).from(submissions).where(eq(submissions.status, 'pending'));
  if (waiting.some((w) => canonicalizeUrl(w.officialUrl) === url)) throw new ApiError(409, 'That page has already been suggested and is waiting for review.');
  const [{ n } = { n: 0 }] = await db().select({ n: count() }).from(submissions).where(and(eq(submissions.submittedBy, userId), eq(submissions.status, 'pending')));
  if (n >= 10) throw new ApiError(429, 'You have 10 submissions waiting for review. Try again after some are reviewed.');
  await db().insert(submissions).values({ ...input, officialUrl: safeHttpUrl(input.officialUrl)!, submittedBy: userId });
}

export const pendingSubmissions = () => db().select().from(submissions).where(eq(submissions.status, 'pending')).orderBy(submissions.createdAt).limit(100);

/** Approval publishes a listing as "community submitted". Verifying it is a separate, deliberate step. */
export async function reviewSubmission(actorId: string, id: string, decision: { action: 'approve' | 'reject'; note: string | null }) {
  await db().transaction(async (tx) => {
    const [s] = await tx.select().from(submissions).where(and(eq(submissions.id, id), eq(submissions.status, 'pending'))).for('update');
    if (!s) throw new ApiError(404, 'That submission was already reviewed.');
    const now = new Date();
    let opportunityId: string | null = null;
    if (decision.action === 'approve') {
      const facts = { deadlineKind: s.deadlineOn ? 'date_only' : 'not_confirmed', deadlineOn: s.deadlineOn, deadlineAt: null, deadlineTimezone: null, eventStart: null, eventEnd: null, category: s.category };
      const [created] = await tx.insert(opportunities).values({
        title: s.title, organization: s.organization, category: s.category, slug: slugify(s.title, s.organization, `community:${s.id}`), officialUrl: s.officialUrl, applicationUrl: s.officialUrl, canonicalUrl: canonicalizeUrl(s.officialUrl),
        descriptionOrigin: 'reviewer', verificationStatus: 'community_submitted', verificationMethod: 'Submitted by a student and approved by a moderator', deadlineKind: facts.deadlineKind, deadlineOn: s.deadlineOn, expiresAt: computeExpiry(facts),
        searchText: searchTextFor({ category: s.category as CategorySlug, subcategory: 'other', skills: [], themes: [], city: null, region: null, countries: [], locationText: null, participationMode: 'unspecified' }),
      }).returning({ id: opportunities.id });
      opportunityId = created!.id;
      await tx.insert(opportunitySources).values({ opportunityId, sourceId: 'community', externalId: s.id, sourceUrl: s.officialUrl, contentHash: s.id, firstSeenAt: now, lastSeenAt: now });
    }
    await tx.update(submissions).set({ status: decision.action === 'approve' ? 'approved' : 'rejected', reviewNote: decision.note, reviewedAt: now, opportunityId }).where(eq(submissions.id, id));
    await audit(tx, actorId, `submission.${decision.action}`, 'submission', id, { opportunityId, note: decision.note });
  });
}

export async function createReport(userId: string | null, input: { opportunityId: string; reason: string; details: string | null }) {
  const [exists] = await db().select({ id: opportunities.id }).from(opportunities).where(eq(opportunities.id, input.opportunityId));
  if (!exists) throw new ApiError(404, 'That listing no longer exists.');
  await db().insert(reports).values({ ...input, reportedBy: userId });
}
export const openReports = () => db().select({ report: reports, title: opportunities.title, slug: opportunities.slug }).from(reports).innerJoin(opportunities, eq(opportunities.id, reports.opportunityId)).where(eq(reports.status, 'open')).orderBy(reports.createdAt).limit(100);
export async function resolveReport(actorId: string, id: string, status: 'resolved' | 'dismissed') {
  await db().transaction(async (tx) => {
    const changed = await tx.update(reports).set({ status, resolvedAt: new Date() }).where(and(eq(reports.id, id), eq(reports.status, 'open'))).returning({ id: reports.id });
    if (!changed.length) throw new ApiError(404, 'That report was already handled.');
    await audit(tx, actorId, `report.${status}`, 'report', id);
  });
}

/* ---------- Sources, categories, logs ---------- */

export async function setSourceEnabled(actorId: string, id: string, enabled: boolean) {
  await db().transaction(async (tx) => {
    const changed = await tx.update(sources).set({ enabled }).where(and(eq(sources.id, id), sql`${sources.adapter} <> 'manual'`)).returning({ id: sources.id });
    if (!changed.length) throw new ApiError(404, 'That source was not found.');
    await audit(tx, actorId, enabled ? 'source.enabled' : 'source.disabled', 'source', id);
  });
}
export const recordManualSync = (actorId: string, id: string) => db().transaction((tx) => audit(tx, actorId, 'source.sync_requested', 'source', id));

export const recentRuns = (sourceId?: string) => db().select({ run: syncRuns, sourceName: sources.name }).from(syncRuns).innerJoin(sources, eq(sources.id, syncRuns.sourceId)).where(sourceId ? eq(syncRuns.sourceId, sourceId) : undefined).orderBy(desc(syncRuns.startedAt)).limit(60);
export const recentAudit = () => db().select({ entry: auditLog, actor: user.name }).from(auditLog).leftJoin(user, eq(user.id, auditLog.actorId)).orderBy(desc(auditLog.createdAt)).limit(100);

export async function updateCategory(actorId: string, slug: string, input: z.infer<typeof adminCategoryRequest>) {
  await db().transaction(async (tx) => {
    const changed = await tx.update(categories).set(input).where(eq(categories.slug, slug)).returning({ slug: categories.slug });
    if (!changed.length) throw new ApiError(404, 'That category was not found.');
    await audit(tx, actorId, 'category.updated', 'category', slug, input);
  });
}
