import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { searchQuery } from '@/contracts';
import { closeDb, db, withUser } from '@/db/client';
import { notifications, opportunities, sources, submissions } from '@/db/schema';
import { registerCatalogue } from '@/ingest/pipeline';
import { FIXTURE_SOURCES } from '../fixtures/feeds';
import { addDays, zonedToInstant } from '@/lib/dates';
import { changeListing, createSubmission, reviewSubmission } from '@/server/admin';
import { searchListings } from '@/server/listings';
import { deliverDueNotifications } from '@/server/maintenance';
import { addChecklistItem, getApplication, setChecklistItem, setReminders, trackApplication } from '@/server/student';
import { addUser, reset, world } from './helpers';

const NOW = new Date();
const today = NOW.toISOString().slice(0, 10);
const later = (ms: number) => new Date(NOW.getTime() + ms);
let w: ReturnType<typeof world>;
const byTitle = async (t: string) => (await db().select().from(opportunities).where(eq(opportunities.title, t)))[0]!;
const reminders = () => withUser('asha', (tx) => tx.select().from(notifications));
/** The hackathon closes at 23:59 in India; this is that moment `days` from today. */
const closing = (days: number) => zonedToInstant(addDays(today, days), '23:59', 'Asia/Kolkata').getTime();
const moveDeadline = async (days: number) => {
  w.write((f) => { f.registry[0]!.deadline = { date: addDays(today, days), time: '23:59' }; });
  await w.sync('fx-registry', later(1000));
};

beforeEach(async () => {
  await reset();
  w = world(NOW);
  await w.sync('fx-registry', NOW);
  await Promise.all([addUser('asha'), addUser('admin', 'admin')]);
});
afterAll(closeDb);

describe('reminders follow a moved deadline', () => {
  const set = async (hours: number) => setReminders('asha', (await byTitle('Fixture Hack 2027')).id, [hours]);
  it('moves a waiting reminder when the organizer extends', async () => {
    await set(24);
    await moveDeadline(18);
    expect(await reminders()).toMatchObject([{ status: 'scheduled', scheduledAt: new Date(closing(18) - 24 * 3_600_000) }]);
  });
  it('reminds again when a deadline is extended after the reminder was shown', async () => {
    await set(24);
    await deliverDueNotifications(new Date(closing(12) - 3_600_000));
    expect(await reminders()).toMatchObject([{ status: 'sent' }]);
    await moveDeadline(18);
    expect(await reminders()).toMatchObject([{ status: 'scheduled', sentAt: null, scheduledAt: new Date(closing(18) - 24 * 3_600_000) }]);
  });
  it('shows the reminder at once when the new time has already gone by', async () => {
    await set(168);
    await moveDeadline(2);
    const [r] = await reminders();
    expect(r!.status).toBe('scheduled');
    expect(r!.scheduledAt).toEqual(later(1000)); // the moment of that sync
  });
  it('follows a correction made by an administrator', async () => {
    await set(24);
    await changeListing('admin', (await byTitle('Fixture Hack 2027')).id, { action: 'edit', fields: { deadline: { kind: 'exact', date: addDays(today, 15), time: '23:59', timezone: 'Asia/Kolkata' } } });
    expect(await reminders()).toMatchObject([{ scheduledAt: new Date(closing(15) - 24 * 3_600_000) }]);
  });
  it('cancels a waiting reminder when the deadline is withdrawn', async () => {
    await set(24);
    await changeListing('admin', (await byTitle('Fixture Hack 2027')).id, { action: 'edit', fields: { deadline: { kind: 'not_confirmed' } } });
    expect(await reminders()).toMatchObject([{ status: 'cancelled' }]);
  });
  it('never claims to set a reminder that it did not store', async () => {
    const { id } = await byTitle('Fixture Hack 2027');
    await set(24);
    await deliverDueNotifications(new Date(closing(12) - 3_600_000));
    await db().update(opportunities).set({ deadlineAt: new Date(closing(18)), expiresAt: new Date(closing(18)) }).where(eq(opportunities.id, id));
    expect((await set(24)).scheduled).toHaveLength(1);
    expect(await reminders()).toMatchObject([{ status: 'scheduled', sentAt: null }]);
  });
});

describe('sync', () => {
  it('does not close a listing that is still in the feed with a broken link', async () => {
    await w.sync('fx-greenhouse', NOW);
    w.write((f) => { f.greenhouse.jobs[0]!.absolute_url = 'javascript:void(0)'; });
    await w.sync('fx-greenhouse', later(60_000));
    expect((await byTitle('Machine Learning Intern')).closedAt).toBeNull();
  });
});

describe('suggestions from students', () => {
  const suggestion = { title: 'Zeta Build Night', organization: 'Zeta Club', category: 'hackathon' as const, officialUrl: 'https://zeta.fixture.example/night', deadlineOn: null, notes: null };
  it('can be found by category once approved', async () => {
    await createSubmission('asha', suggestion);
    const [s] = await db().select().from(submissions);
    await reviewSubmission('admin', s!.id, { action: 'approve', note: null });
    const found = await searchListings(searchQuery.parse({ q: 'contests' }), null);
    expect(found.items.map((l) => l.title)).toContain('Zeta Build Night');
  });
  it('refuses a deadline that has already passed', async () => {
    await expect(createSubmission('asha', { ...suggestion, deadlineOn: addDays(today, -3) })).rejects.toMatchObject({ status: 400 });
  });
  it('refuses a page that is already waiting for review', async () => {
    await createSubmission('asha', suggestion);
    await expect(createSubmission('asha', { ...suggestion, officialUrl: 'https://www.zeta.fixture.example/night/' })).rejects.toMatchObject({ status: 409 });
  });
});

describe('checklists', () => {
  it('adds a new item at the end after one was removed', async () => {
    const { id } = await trackApplication('asha', (await byTitle('Fixture Hack 2027')).id, 'interested');
    await addChecklistItem('asha', id, 'Resume');
    await addChecklistItem('asha', id, 'Transcript');
    await setChecklistItem('asha', (await getApplication('asha', id))!.checklist[0]!.id, null);
    await addChecklistItem('asha', id, 'Abstract');
    expect((await getApplication('asha', id))!.checklist.map((c) => c.label)).toEqual(['Resume', 'Transcript', 'Abstract']);
  });
});

describe('a source whose feed has gone', () => {
  it('is turned off, keeps its place in the list and says why', async () => {
    const gone = { ...FIXTURE_SOURCES.find((s) => s.id === 'fx-greenhouse')!, retired: 'The board stopped answering.' };
    await registerCatalogue([gone]);
    const [row] = await db().select().from(sources).where(eq(sources.id, 'fx-greenhouse'));
    expect(row).toMatchObject({ enabled: false });
    expect(row!.permissionNote).toContain('The board stopped answering.');
  });
});
