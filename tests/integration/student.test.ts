import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProfileRequest } from '@/contracts';
import { closeDb, db, withUser } from '@/db/client';
import { applications, auditLog, notifications, opportunities, opportunitySources, profiles, reports, savedOpportunities, submissions, user } from '@/db/schema';
import { changeListing, createSubmission, resolveDuplicate, reviewSubmission, setSourceEnabled } from '@/server/admin';
import { calendarEntries } from '@/server/calendar';
import { present } from '@/server/listings';
import { deliverDueNotifications } from '@/server/maintenance';
import { addChecklistItem, calendarListings, deleteApplication, dismissReminder, dueReminders, exportAccount, getApplication, listApplications, saveProfile, setChecklistItem, setReminders, setSaved, trackApplication, updateApplication } from '@/server/student';
import { duplicateCandidates } from '@/db/schema';
import { addUser, reset, world } from './helpers';

const NOW = new Date();
let hack: string, research: string, ambassador: string, w: ReturnType<typeof world>;
const idOf = async (t: string) => (await db().select({ id: opportunities.id }).from(opportunities).where(eq(opportunities.title, t)))[0]!.id;
const listing = async (id: string) => (await db().select().from(opportunities).where(eq(opportunities.id, id)))[0]!;
const profile: ProfileRequest = { name: 'Asha', country: 'IN', region: null, city: null, university: null, course: null, educationLevel: 'bachelors', graduationYear: 2029, programYears: 4, isAdult: true, skills: ['Python'], interests: ['ai_ml'], preferredCategories: ['internship'], preferredLocations: [], remotePreference: 'any', timezone: 'Asia/Kolkata', remindersEnabled: true, reminderHours: [168, 72, 24] };

beforeEach(async () => {
  await reset();
  w = world(NOW);
  await w.sync('fx-registry', NOW);
  [hack, research, ambassador] = await Promise.all([idOf('Fixture Hack 2027'), idOf('Fixture Summer Research'), idOf('Fixture Campus Ambassadors')]);
  await Promise.all([addUser('asha'), addUser('ben'), addUser('admin', 'admin')]);
});
afterAll(closeDb);

describe('privacy between students', () => {
  it('the database hides other people’s rows even from a query with no filter', async () => {
    await setSaved('asha', hack, true);
    const { id } = await trackApplication('asha', hack, 'interested');
    await updateApplication('asha', id, { notes: 'private' });
    await saveProfile('asha', profile);
    for (const table of [savedOpportunities, applications, profiles]) {
      expect(await withUser('asha', (tx) => tx.select().from(table))).toHaveLength(1);
      expect(await withUser('ben', (tx) => tx.select().from(table))).toHaveLength(0);
    }
    expect(await withUser('ben', (tx) => tx.update(applications).set({ notes: 'changed' }).returning())).toHaveLength(0);
    expect(await withUser('ben', (tx) => tx.delete(applications).returning())).toHaveLength(0);
    expect((await getApplication('asha', id))!.application.notes).toBe('private');
  });
  it('blocks writing rows in someone else’s name', async () => {
    await expect(withUser('ben', (tx) => tx.insert(savedOpportunities).values({ userId: 'asha', opportunityId: hack }))).rejects.toMatchObject({ cause: { message: expect.stringMatching(/row-level security/) } });
  });
  it('cannot change listings, accounts or roles from a student connection', async () => {
    for (const q of [sql`update opportunities set title = 'x'`, sql`select * from "user"`, sql`update "user" set role = 'admin'`, sql`select * from session`, sql`select * from audit_log`]) await expect(withUser('ben', (tx) => tx.execute(q))).rejects.toMatchObject({ cause: { message: expect.stringMatching(/permission denied/) } });
  });
  it('does not leak identity between pooled connections', async () => {
    await setSaved('asha', hack, true);
    await Promise.all(Array.from({ length: 30 }, async (_, i) => { const who = i % 2 ? 'asha' : 'ben'; expect(await withUser(who, (tx) => tx.select().from(savedOpportunities))).toHaveLength(i % 2); }));
    expect((await db().execute<{ who: string | null }>(sql`select nullif(current_setting('app.user_id', true), '') as who`)).rows[0]!.who).toBeNull();
  });
  it('service functions answer "not found" for another student’s ids', async () => {
    const { id } = await trackApplication('asha', hack, 'interested');
    const item = await addChecklistItem('asha', id, 'Transcript');
    await expect(updateApplication('ben', id, { notes: 'x' })).rejects.toMatchObject({ status: 404 });
    await expect(deleteApplication('ben', id)).rejects.toMatchObject({ status: 404 });
    await expect(addChecklistItem('ben', id, 'x')).rejects.toMatchObject({ status: 404 });
    await expect(setChecklistItem('ben', item.id, true)).rejects.toMatchObject({ status: 404 });
    expect(await getApplication('ben', id)).toBeNull();
  });
});

describe('application tracking', () => {
  it('starts a checklist from the listing and records each stage', async () => {
    const { id } = await trackApplication('asha', hack, 'interested');
    expect(await trackApplication('asha', hack, 'applied')).toEqual({ id, created: false });
    for (const status of ['preparing', 'applied', 'interview', 'accepted'] as const) await updateApplication('asha', id, { status });
    const a = (await getApplication('asha', id))!;
    expect(a.checklist.map((c) => c.label)).toEqual(['Idea summary']);
    expect(a.events.map((e) => e.toStatus)).toEqual(['interested', 'preparing', 'applied', 'interview', 'accepted']);
    expect(a.application.appliedOn).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it('does not log a stage that did not change', async () => {
    const { id } = await trackApplication('asha', hack, 'interested');
    await updateApplication('asha', id, { status: 'interested' });
    expect((await getApplication('asha', id))!.events).toHaveLength(1);
  });
  it('keeps the application when the listing closes', async () => {
    await trackApplication('asha', ambassador, 'applied');
    w.write((f) => { f.registry.splice(3, 1); });
    await w.sync('fx-registry', new Date(NOW.getTime() + 60_000));
    expect((await listApplications('asha')).map((r) => r.listing.availability)).toEqual(['closed']);
  });
});

describe('reminders', () => {
  const scheduled = () => withUser('asha', (tx) => tx.select().from(notifications).where(eq(notifications.status, 'scheduled')));
  it('setting them twice does not create duplicates', async () => {
    await setReminders('asha', hack, [168, 72, 24]);
    await setReminders('asha', hack, [168, 72, 24]);
    expect(await scheduled()).toHaveLength(3);
    await expect(withUser('asha', (tx) => tx.insert(notifications).values({ userId: 'asha', opportunityId: hack, hoursBefore: 24, scheduledAt: NOW }))).rejects.toMatchObject({ cause: { message: expect.stringMatching(/notification_once/) } });
  });
  it('refuses when there is no deadline to count from', async () => expect(setReminders('asha', ambassador, [24])).rejects.toMatchObject({ status: 400 }));
  it('stops when an application is withdrawn, and cannot be set again', async () => {
    const { id } = await trackApplication('asha', hack, 'interested');
    await setReminders('asha', hack, [24]);
    await updateApplication('asha', id, { status: 'withdrawn' });
    expect(await scheduled()).toHaveLength(0);
    await expect(setReminders('asha', hack, [24])).rejects.toMatchObject({ status: 400 });
  });
  it('shows a due reminder without a worker, and hides it once the listing closes', async () => {
    await setReminders('asha', hack, [24]);
    await db().execute(sql`update notifications set scheduled_at = now() - interval '1 minute'`);
    const due = await dueReminders('asha');
    expect(due).toHaveLength(1);
    expect(await dueReminders('ben')).toHaveLength(0);
    await changeListing('admin', hack, { action: 'close' });
    expect(await dueReminders('asha')).toHaveLength(0);
  });
  it('the worker sends once and cancels reminders for closed listings', async () => {
    await setReminders('asha', hack, [24]);
    await setReminders('asha', research, [24]);
    await db().execute(sql`update notifications set scheduled_at = now() - interval '1 minute'`);
    await changeListing('admin', research, { action: 'close' });
    expect(await deliverDueNotifications()).toEqual({ cancelled: 1, sent: 1 });
    expect(await deliverDueNotifications()).toEqual({ cancelled: 0, sent: 0 });
    const [d] = await dueReminders('asha');
    await dismissReminder('asha', d!.id);
    expect(await dueReminders('asha')).toHaveLength(0);
  });
  it('turning reminders off cancels them', async () => { await setReminders('asha', hack, [24]); await saveProfile('asha', { ...profile, remindersEnabled: false }); expect(await scheduled()).toHaveLength(0); });
});

describe('account data', () => {
  it('exports only the student’s own data and deletes all of it with the account', async () => {
    await saveProfile('asha', profile);
    await setSaved('asha', hack, true);
    await trackApplication('ben', hack, 'applied');
    const data = await exportAccount('asha');
    expect(data.saved).toHaveLength(1);
    expect(data.applications).toHaveLength(0);
    expect(JSON.stringify(data)).not.toMatch(/ben|password/);
    await db().delete(user).where(eq(user.id, 'asha'));
    for (const t of ['profiles', 'saved_opportunities', 'applications', 'notifications']) expect((await db().execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(t)} where user_id = 'asha'`)).rows[0]!.n).toBe(0);
  });
  it('puts saved and active listings in the calendar', async () => {
    await setSaved('asha', hack, true);
    const { id } = await trackApplication('asha', research, 'applied');
    expect((await calendarListings('asha')).flatMap(calendarEntries).map((e) => e.when.kind)).toEqual(expect.arrayContaining(['instant', 'dates']));
    await updateApplication('asha', id, { status: 'rejected' });
    expect(await calendarListings('asha')).toHaveLength(1);
  });
});

describe('administration', () => {
  it('a correction survives the next sync and is written to the audit log', async () => {
    await changeListing('admin', hack, { action: 'edit', fields: { title: 'Fixture Hack, corrected', deadline: { kind: 'exact', date: '2028-03-01', time: '18:00', timezone: 'Asia/Kolkata' } } });
    w.write((f) => { f.registry[0]!.prizes = 'New prize'; });
    await w.sync('fx-registry', new Date(NOW.getTime() + 60_000));
    expect(await listing(hack)).toMatchObject({ title: 'Fixture Hack, corrected', deadlineAt: new Date('2028-03-01T12:30:00Z'), expiresAt: new Date('2028-03-01T12:30:00Z'), prizeDetails: 'New prize' });
    const [entry] = await db().select().from(auditLog);
    expect(entry).toMatchObject({ actorId: 'admin', action: 'listing.edit', targetId: hack });
  });
  it('a rejected listing stays rejected after a sync', async () => {
    await changeListing('admin', hack, { action: 'reject', note: 'Not genuine' });
    w.write((f) => { f.registry[0]!.prizes = 'Changed'; });
    await w.sync('fx-registry', new Date(NOW.getTime() + 60_000));
    expect((await listing(hack)).verificationStatus).toBe('rejected');
    await expect(setSaved('asha', hack, true)).rejects.toMatchObject({ status: 404 });
  });
  it('the audit log cannot be edited or deleted', async () => {
    await changeListing('admin', hack, { action: 'close' });
    await expect(db().update(auditLog).set({ action: 'nothing' })).rejects.toMatchObject({ cause: { message: expect.stringMatching(/append-only/) } });
    await expect(db().delete(auditLog)).rejects.toMatchObject({ cause: { message: expect.stringMatching(/append-only/) } });
    await db().delete(user).where(eq(user.id, 'admin'));
    expect((await db().select().from(auditLog))[0]).toMatchObject({ actorId: null, action: 'listing.close' });
  });
  it('a suggestion is invisible until approved, and approved is not verified', async () => {
    await createSubmission('asha', { title: 'Fixture Community Event', organization: 'Fixture Club', category: 'event', officialUrl: 'https://club.fixture.example/e', deadlineOn: null, notes: null });
    expect(await db().select().from(opportunities).where(eq(opportunities.title, 'Fixture Community Event'))).toHaveLength(0);
    const [s] = await db().select().from(submissions);
    await reviewSubmission('admin', s!.id, { action: 'approve', note: null });
    const o = present(await listing(await idOf('Fixture Community Event')));
    expect(o).toMatchObject({ trust: 'community_submitted', lastVerifiedAt: null, availability: 'unconfirmed' });
    await expect(reviewSubmission('admin', s!.id, { action: 'approve', note: null })).rejects.toMatchObject({ status: 404 });
    await expect(createSubmission('ben', { title: 'Same page again', organization: 'X Club', category: 'event', officialUrl: 'http://www.club.fixture.example/e/?utm_source=z', deadlineOn: null, notes: null })).rejects.toMatchObject({ status: 409 });
  });
  it('merging keeps students’ data, and refuses when notes would be lost', async () => {
    const [leftId, rightId] = [hack, research].sort() as [string, string];
    const pair = async () => (await db().insert(duplicateCandidates).values({ leftId, rightId, score: '0.8' }).returning())[0]!.id;
    await trackApplication('asha', hack, 'interested');
    await trackApplication('asha', research, 'interested');
    const id = await pair();
    await expect(resolveDuplicate('admin', id, { action: 'merge', keepId: hack })).rejects.toMatchObject({ status: 409 });
    await db().delete(applications).where(eq(applications.opportunityId, hack));
    await setSaved('ben', research, true);
    await resolveDuplicate('admin', id, { action: 'merge', keepId: hack });
    expect((await listApplications('asha')).map((r) => r.listing.id)).toEqual([hack]);
    expect(await withUser('ben', (tx) => tx.select({ id: savedOpportunities.opportunityId }).from(savedOpportunities))).toEqual([{ id: hack }]);
    expect(await db().select().from(opportunitySources).where(eq(opportunitySources.opportunityId, hack))).toHaveLength(2);
    expect(await listing(research)).toBeUndefined();
  });
  it('a disabled source cannot be synced', async () => { await setSourceEnabled('admin', 'fx-registry', false); await expect(w.sync('fx-registry', NOW)).rejects.toThrow(/disabled/); });
  it('reports survive the reporter deleting their account', async () => {
    await db().insert(reports).values({ opportunityId: hack, reportedBy: 'ben', reason: 'closed' });
    await db().delete(user).where(eq(user.id, 'ben'));
    expect((await db().select().from(reports))[0]).toMatchObject({ reportedBy: null, status: 'open' });
  });
});

describe('database rules', () => {
  it('refuse contradictory records', async () => {
    const base = { slug: 's', title: 'Fixture', organization: 'F', category: 'event', officialUrl: 'https://a.example', canonicalUrl: 'https://a.example' };
    await expect(db().insert(opportunities).values({ ...base, deadlineKind: 'exact' })).rejects.toMatchObject({ cause: { message: expect.stringMatching(/deadline_consistent/) } });
    await expect(db().insert(opportunities).values({ ...base, verificationStatus: 'verified' })).rejects.toMatchObject({ cause: { message: expect.stringMatching(/verified_has_time/) } });
    await expect(db().insert(opportunities).values({ ...base, eventStart: '2027-02-02', eventEnd: '2027-02-01' })).rejects.toMatchObject({ cause: { message: expect.stringMatching(/event_order/) } });
  });
  it('every table has row-level security switched on', async () => expect((await db().execute(sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)).rows).toEqual([]));
});
