import 'server-only';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { cache } from 'react';
import type { z } from 'zod';
import { searchQuery, type applicationPatch, type ProfileRequest, type SearchQuery } from '@/contracts';
import { db, withUser, type Transaction } from '@/db/client';
import { applicationEvents, applications, checklistItems, notifications, opportunities, profiles, savedOpportunities, savedSearches, user, type Opportunity, type Profile } from '@/db/schema';
import { toCsv } from '@/lib/csv';
import { dateIn, formatInstant } from '@/lib/dates';
import { planReminders } from '@/lib/reminders';
import { APPLICATION_STATUSES, CATEGORY_DEFAULTS, DEFAULT_COUNTRY, DEFAULT_REMINDER_HOURS, DEFAULT_TIMEZONE, rollingLabel, TERMINAL_APPLICATION_STATUSES, type ApplicationStatus, type CategorySlug } from '@/lib/taxonomy';
import { activeFilters, searchHref } from '@/lib/filters';
import { ApiError } from './http';
import { countListings, present } from './listings';
import { replanReminders } from './maintenance';

/* Every function here reads and writes as the signed-in student (see withUser). */

const emptyProfile = (userId: string): Profile => ({
  userId, country: DEFAULT_COUNTRY, region: null, city: null, university: null, educationLevel: null, course: null, graduationYear: null, programYears: null, isAdult: null, skills: [], interests: [], preferredCategories: [], preferredLocations: [],
  remotePreference: 'any', timezone: DEFAULT_TIMEZONE, remindersEnabled: true, reminderHours: [...DEFAULT_REMINDER_HOURS], createdAt: new Date(0), updatedAt: new Date(0),
});

/** `complete` is false until the student has saved a profile, so defaults are never mistaken for their answers. */
export const getProfile = cache(async (userId: string): Promise<{ profile: Profile; complete: boolean }> => {
  const [row] = await withUser(userId, (tx) => tx.select().from(profiles).where(eq(profiles.userId, userId)));
  return row ? { profile: row, complete: true } : { profile: emptyProfile(userId), complete: false };
});

export async function saveProfile(userId: string, input: ProfileRequest) {
  const { name, ...fields } = input;
  await withUser(userId, async (tx) => {
    await tx.insert(profiles).values({ userId, ...fields }).onConflictDoUpdate({ target: profiles.userId, set: { ...fields, updatedAt: new Date() } });
    if (!fields.remindersEnabled) await tx.update(notifications).set({ status: 'cancelled' }).where(eq(notifications.status, 'scheduled'));
    else await replanReminders(tx, { waitingOnly: true });
  });
  await db().update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
}

async function visibleOpportunity(tx: Transaction, id: string): Promise<Opportunity> {
  const [row] = await tx.select().from(opportunities).where(eq(opportunities.id, id));
  if (!row) throw new ApiError(404, 'That listing no longer exists.');
  return row;
}

/* ---------- Saved ---------- */

export async function setSaved(userId: string, opportunityId: string, saved: boolean) {
  await withUser(userId, async (tx) => {
    if (saved) {
      await visibleOpportunity(tx, opportunityId);
      await tx.insert(savedOpportunities).values({ userId, opportunityId }).onConflictDoNothing();
    } else await tx.delete(savedOpportunities).where(eq(savedOpportunities.opportunityId, opportunityId));
  });
}

export const listSaved = (userId: string) => withUser(userId, async (tx) => {
  const rows = await tx.select({ savedAt: savedOpportunities.savedAt, opportunity: opportunities }).from(savedOpportunities).innerJoin(opportunities, eq(opportunities.id, savedOpportunities.opportunityId)).orderBy(desc(savedOpportunities.savedAt));
  return rows.map((r) => ({ savedAt: r.savedAt, listing: present(r.opportunity) }));
});

/** What the student has already done with these listings. */
export async function relationTo(userId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { saved: boolean; applicationId: string | null; status: ApplicationStatus | null }>();
  return withUser(userId, async (tx) => {
    const saved = await tx.select({ id: savedOpportunities.opportunityId }).from(savedOpportunities).where(inArray(savedOpportunities.opportunityId, ids));
    const tracked = await tx.select({ id: applications.opportunityId, applicationId: applications.id, status: applications.status }).from(applications).where(inArray(applications.opportunityId, ids));
    return new Map(ids.map((id) => {
      const t = tracked.find((x) => x.id === id);
      return [id, { saved: saved.some((s) => s.id === id), applicationId: t?.applicationId ?? null, status: (t?.status as ApplicationStatus) ?? null }];
    }));
  });
}

/* ---------- Saved searches ---------- */

const MAX_SEARCHES = 20;

/** Reads an address query into filters. Repeated names become lists, as they do in a page's address. */
function filtersOf(query: string): SearchQuery {
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(new URLSearchParams(query).keys())) { const all = new URLSearchParams(query).getAll(key); raw[key] = all.length > 1 ? all : all[0]!; }
  return searchQuery.parse(raw);
}
/** One spelling for each search, whatever order its filters came in. Sorting and the page number are left out. */
export const canonicalQuery = (f: SearchQuery) => searchHref('/', f, { sort: null }).slice(2);

export async function saveSearch(userId: string, query: string) {
  const f = filtersOf(query);
  if (!activeFilters(f).length) throw new ApiError(400, 'Search for something or choose a filter first.');
  return withUser(userId, async (tx) => {
    const [{ n } = { n: 0 }] = await tx.select({ n: sql<number>`count(*)::int` }).from(savedSearches);
    if (n >= MAX_SEARCHES) throw new ApiError(400, `You can keep ${MAX_SEARCHES} searches. Remove one first.`);
    await tx.insert(savedSearches).values({ userId, query: canonicalQuery(f) }).onConflictDoNothing();
  });
}

/** Each saved search with the number of matching listings found since the student last looked at it. */
export async function listSearches(userId: string) {
  const rows = await withUser(userId, (tx) => tx.select().from(savedSearches).orderBy(desc(savedSearches.createdAt)));
  if (!rows.length) return [];
  const { profile, complete } = await getProfile(userId);
  return Promise.all(rows.map(async (r) => {
    const f = filtersOf(r.query);
    return { id: r.id, query: r.query, seenAt: r.seenAt, name: activeFilters(f).map((x) => x.label).join(', '), href: `/opportunities?${r.query}`, fresh: await countListings(f, complete ? profile : null, r.seenAt) };
  }));
}

export async function markSearchSeen(userId: string, id: string, at = new Date()) {
  const changed = await withUser(userId, (tx) => tx.update(savedSearches).set({ seenAt: at }).where(eq(savedSearches.id, id)).returning({ id: savedSearches.id }));
  if (!changed.length) throw new ApiError(404, 'That saved search was not found.');
}
export async function deleteSearch(userId: string, id: string) {
  const gone = await withUser(userId, (tx) => tx.delete(savedSearches).where(eq(savedSearches.id, id)).returning({ id: savedSearches.id }));
  if (!gone.length) throw new ApiError(404, 'That saved search was not found.');
}

/* ---------- Applications ---------- */

export async function trackApplication(userId: string, opportunityId: string, status: ApplicationStatus) {
  const { profile } = await getProfile(userId);
  return withUser(userId, async (tx) => {
    const target = await visibleOpportunity(tx, opportunityId);
    const [created] = await tx.insert(applications).values({ userId, opportunityId, status, appliedOn: status === 'applied' ? dateIn(new Date(), profile.timezone) : null }).onConflictDoNothing().returning({ id: applications.id });
    if (!created) {
      const [existing] = await tx.select({ id: applications.id }).from(applications).where(eq(applications.opportunityId, opportunityId));
      return { id: existing!.id, created: false };
    }
    await tx.insert(applicationEvents).values({ userId, applicationId: created.id, toStatus: status });
    if (target.requiredDocuments.length) await tx.insert(checklistItems).values(target.requiredDocuments.map((label, position) => ({ userId, applicationId: created.id, label: label.slice(0, 120), position })));
    return { id: created.id, created: true };
  });
}

export async function updateApplication(userId: string, id: string, patch: z.infer<typeof applicationPatch>) {
  const { profile } = await getProfile(userId);
  await withUser(userId, async (tx) => {
    const [current] = await tx.select().from(applications).where(eq(applications.id, id)).for('update');
    if (!current) throw new ApiError(404, 'That application was not found.');
    const changes: Partial<typeof applications.$inferInsert> = { ...patch, updatedAt: new Date() };
    if (patch.status && patch.status !== current.status) {
      await tx.insert(applicationEvents).values({ userId, applicationId: id, fromStatus: current.status, toStatus: patch.status });
      if (patch.status === 'applied' && !current.appliedOn && patch.appliedOn === undefined) changes.appliedOn = dateIn(new Date(), profile.timezone);
      if (TERMINAL_APPLICATION_STATUSES.includes(patch.status)) await tx.update(notifications).set({ status: 'cancelled' }).where(and(eq(notifications.opportunityId, current.opportunityId), eq(notifications.status, 'scheduled')));
    }
    await tx.update(applications).set(changes).where(eq(applications.id, id));
    // Leaving a final stage, for example after a wrong click, brings back the reminders it stopped.
    if (patch.status && TERMINAL_APPLICATION_STATUSES.includes(current.status as ApplicationStatus)) await replanReminders(tx, { opportunityId: current.opportunityId, waitingOnly: true });
  });
}

export async function deleteApplication(userId: string, id: string) {
  const gone = await withUser(userId, async (tx) => {
    const rows = await tx.delete(applications).where(eq(applications.id, id)).returning({ opportunityId: applications.opportunityId });
    if (rows[0]) await replanReminders(tx, { opportunityId: rows[0].opportunityId, waitingOnly: true });
    return rows;
  });
  if (!gone.length) throw new ApiError(404, 'That application was not found.');
}

export const listApplications = (userId: string) => withUser(userId, async (tx) => {
  const rows = await tx.select({ application: applications, opportunity: opportunities }).from(applications).innerJoin(opportunities, eq(opportunities.id, applications.opportunityId)).orderBy(desc(applications.updatedAt));
  return rows.map((r) => ({ application: r.application, listing: present(r.opportunity) }));
});

export const getApplication = (userId: string, id: string) => withUser(userId, async (tx) => {
  const [row] = await tx.select({ application: applications, opportunity: opportunities }).from(applications).innerJoin(opportunities, eq(opportunities.id, applications.opportunityId)).where(eq(applications.id, id));
  if (!row) return null;
  const events = await tx.select().from(applicationEvents).where(eq(applicationEvents.applicationId, id)).orderBy(asc(applicationEvents.createdAt));
  const checklist = await tx.select().from(checklistItems).where(eq(checklistItems.applicationId, id)).orderBy(asc(checklistItems.position), asc(checklistItems.label));
  return { application: row.application, listing: present(row.opportunity), events, checklist };
});

export async function addChecklistItem(userId: string, applicationId: string, label: string) {
  return withUser(userId, async (tx) => {
    const [mine] = await tx.select({ id: applications.id }).from(applications).where(eq(applications.id, applicationId));
    if (!mine) throw new ApiError(404, 'That application was not found.');
    const [{ n, next } = { n: 0, next: 0 }] = await tx.select({ n: sql<number>`count(*)::int`, next: sql<number>`coalesce(max(${checklistItems.position}) + 1, 0)::int` }).from(checklistItems).where(eq(checklistItems.applicationId, applicationId));
    if (n >= 40) throw new ApiError(400, 'A checklist can hold 40 items.');
    const [item] = await tx.insert(checklistItems).values({ userId, applicationId, label, position: next }).returning();
    return item!;
  });
}

export async function setChecklistItem(userId: string, id: string, done: boolean | null) {
  const changed = await withUser(userId, (tx) => (done === null ? tx.delete(checklistItems).where(eq(checklistItems.id, id)).returning({ id: checklistItems.id }) : tx.update(checklistItems).set({ done }).where(eq(checklistItems.id, id)).returning({ id: checklistItems.id })));
  if (!changed.length) throw new ApiError(404, 'That checklist item was not found.');
}

/* ---------- Reminders ---------- */

/** Replaces the schedule for one listing. The unique constraint makes repeats impossible. */
export async function setReminders(userId: string, opportunityId: string, hours: number[]) {
  const { profile } = await getProfile(userId);
  return withUser(userId, async (tx) => {
    const target = await visibleOpportunity(tx, opportunityId);
    if (hours.length && !profile.remindersEnabled) throw new ApiError(400, 'Reminders are turned off in your profile.');
    const [application] = await tx.select({ status: applications.status }).from(applications).where(eq(applications.opportunityId, opportunityId));
    if (hours.length && application && TERMINAL_APPLICATION_STATUSES.includes(application.status as ApplicationStatus)) throw new ApiError(400, 'This application has ended, so there is nothing to be reminded about.');
    const plan = planReminders(target, hours, profile.timezone, new Date());
    if (hours.length && !plan.length) throw new ApiError(400, target.deadlineOn ? 'Those reminder times have already passed.' : 'This listing has no confirmed deadline to count back from.');
    await tx.delete(notifications).where(and(eq(notifications.opportunityId, opportunityId), inArray(notifications.status, ['scheduled', 'cancelled'])));
    // A reminder shown or dismissed for an earlier deadline is set again, never silently skipped.
    if (plan.length) await tx.insert(notifications).values(plan.map((p) => ({ userId, opportunityId, hoursBefore: p.hoursBefore, scheduledAt: p.scheduledAt })))
      .onConflictDoUpdate({ target: [notifications.userId, notifications.opportunityId, notifications.kind, notifications.hoursBefore, notifications.channel], set: { status: 'scheduled', scheduledAt: sql`excluded.scheduled_at`, sentAt: null } });
    return { scheduled: plan.map((p) => ({ hoursBefore: p.hoursBefore, at: p.scheduledAt.toISOString() })) };
  });
}

export const remindersFor = (userId: string, opportunityId: string) => withUser(userId, (tx) => tx.select().from(notifications).where(and(eq(notifications.opportunityId, opportunityId), eq(notifications.status, 'scheduled'))).orderBy(asc(notifications.scheduledAt)));

const reminderIsRelevant = sql`${opportunities.closedAt} is null and (${opportunities.expiresAt} is null or ${opportunities.expiresAt} > now()) and not exists (select 1 from ${applications} a where a.opportunity_id = ${notifications.opportunityId} and a.status in ('withdrawn','rejected','accepted'))`;

/** Reminders whose time has come. Reading them works even when no background worker is running. */
export const dueReminders = cache((userId: string) => withUser(userId, async (tx) => {
  const rows = await tx.select({ id: notifications.id, hoursBefore: notifications.hoursBefore, scheduledAt: notifications.scheduledAt, opportunity: opportunities }).from(notifications).innerJoin(opportunities, eq(opportunities.id, notifications.opportunityId))
    .where(and(inArray(notifications.status, ['scheduled', 'sent']), sql`${notifications.scheduledAt} <= now()`, reminderIsRelevant)).orderBy(desc(notifications.scheduledAt)).limit(50);
  // Several reminders for one listing collapse into the latest.
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.opportunity.id) && seen.add(r.opportunity.id)).map(({ opportunity, ...r }) => ({ ...r, listing: present(opportunity) }));
}));

export const upcomingReminders = (userId: string) => withUser(userId, async (tx) => {
  const rows = await tx.select({ id: notifications.id, hoursBefore: notifications.hoursBefore, scheduledAt: notifications.scheduledAt, opportunity: opportunities }).from(notifications).innerJoin(opportunities, eq(opportunities.id, notifications.opportunityId)).where(and(eq(notifications.status, 'scheduled'), sql`${notifications.scheduledAt} > now()`, reminderIsRelevant)).orderBy(asc(notifications.scheduledAt)).limit(50);
  return rows.map(({ opportunity, ...r }) => ({ ...r, listing: present(opportunity) }));
});

export async function dismissReminder(userId: string, id: string) {
  const changed = await withUser(userId, async (tx) => {
    const [row] = await tx.select({ opportunityId: notifications.opportunityId }).from(notifications).where(eq(notifications.id, id));
    return row ? tx.update(notifications).set({ status: 'dismissed' }).where(and(eq(notifications.opportunityId, row.opportunityId), sql`${notifications.scheduledAt} <= now()`)).returning({ id: notifications.id }) : [];
  });
  if (!changed.length) throw new ApiError(404, 'That reminder was not found.');
}

/* ---------- Calendar and export ---------- */

/** Everything the student saved or is still pursuing. */
export const calendarListings = (userId: string) => withUser(userId, async (tx) => {
  const rows = await tx.select({ opportunity: opportunities }).from(opportunities).where(sql`
    exists (select 1 from ${savedOpportunities} s where s.opportunity_id = ${opportunities.id})
    or exists (select 1 from ${applications} a where a.opportunity_id = ${opportunities.id} and a.status not in ('withdrawn','rejected'))`);
  return rows.map((r) => present(r.opportunity));
});

/** The tracker as a spreadsheet, one row for each application. */
export async function applicationsCsv(userId: string, timezone: string): Promise<string> {
  const rows = await listApplications(userId);
  return toCsv([
    ['Title', 'Organization', 'Type', 'Stage', 'Deadline', 'Applied on', 'Next step', 'Do it by', 'Notes', 'Official page'],
    ...rows.map(({ application: a, listing: l }) => [l.title, l.organization, CATEGORY_DEFAULTS[l.category as CategorySlug].name, APPLICATION_STATUSES[a.status as ApplicationStatus],
      l.deadlineAt ? formatInstant(l.deadlineAt, timezone) : (l.deadlineOn ?? (l.deadlineKind === 'rolling' ? rollingLabel(l.category) : 'Not confirmed')), a.appliedOn ?? '', a.nextAction ?? '', a.nextActionOn ?? '', a.notes ?? '', l.officialUrl]),
  ]);
}

export async function exportAccount(userId: string) {
  const [account] = await db().select({ name: user.name, email: user.email, createdAt: user.createdAt }).from(user).where(eq(user.id, userId));
  return withUser(userId, async (tx) => ({
    exportedAt: new Date().toISOString(), account, profile: (await tx.select().from(profiles))[0] ?? null, saved: await tx.select().from(savedOpportunities), searches: await tx.select().from(savedSearches), applications: await tx.select().from(applications),
    applicationHistory: await tx.select().from(applicationEvents), checklists: await tx.select().from(checklistItems), reminders: await tx.select().from(notifications),
  }));
}
