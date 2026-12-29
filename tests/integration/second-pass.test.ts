import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { searchQuery } from '@/contracts';
import { closeDb, db, withUser } from '@/db/client';
import { duplicateCandidates, notifications, opportunities } from '@/db/schema';
import { addDays, zonedToInstant } from '@/lib/dates';
import { canonicalizeUrl } from '@/lib/url';
import { changeListing, resolveDuplicate } from '@/server/admin';
import { getListing, searchListings, similarListings } from '@/server/listings';
import { deliverDueNotifications } from '@/server/maintenance';
import { deleteSearch, exportAccount, getProfile, listSearches, markSearchSeen, saveProfile, saveSearch, setReminders, trackApplication, updateApplication } from '@/server/student';
import { addUser, reset, world } from './helpers';

const NOW = new Date();
const today = NOW.toISOString().slice(0, 10);
const later = (ms: number) => new Date(NOW.getTime() + ms);
const DAY = 86_400_000;
let w: ReturnType<typeof world>;
const byTitle = async (t: string) => (await db().select().from(opportunities).where(eq(opportunities.title, t)))[0]!;
const reminders = () => withUser('asha', (tx) => tx.select().from(notifications));
const closing = (days: number) => zonedToInstant(addDays(today, days), '23:59', 'Asia/Kolkata').getTime();
const moveDeadline = async (days: number, at = later(1000)) => { w.write((f) => { f.registry[0]!.deadline = { date: addDays(today, days), time: '23:59' }; }); await w.sync('fx-registry', at); };
const PROFILE = { name: 'Asha', country: 'IN', region: null, city: null, university: null, course: null, educationLevel: 'bachelors' as const, graduationYear: 2029, programYears: 4, isAdult: true, skills: ['Python'], interests: [], preferredCategories: [], preferredLocations: [], remotePreference: 'any' as const, timezone: 'Asia/Kolkata', remindersEnabled: true, reminderHours: [24] };
const find = (q: Record<string, string>, profile = null as never) => searchListings(searchQuery.parse(q), profile);
const titles = async (q: Record<string, string>) => (await find(q)).items.map((l) => l.title);
/** A minimal listing with only the facts a test is about. */
const add = async (title: string, set: Partial<typeof opportunities.$inferInsert> = {}) => (await db().insert(opportunities).values({ title, organization: 'Example Co', category: 'internship', slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), officialUrl: `https://x.example/${encodeURIComponent(title)}`, canonicalUrl: `https://x.example/${encodeURIComponent(title)}`, ...set }).returning())[0]!;

beforeEach(async () => {
  await reset();
  w = world(NOW);
  await w.sync('fx-registry', NOW);
  await Promise.all([addUser('asha'), addUser('ben'), addUser('admin', 'admin')]);
});
afterAll(closeDb);

describe('reminders come back when the reason they stopped is gone', () => {
  const set = async () => setReminders('asha', (await byTitle('Fixture Hack 2027')).id, [24]);
  const waiting = async (days: number) => expect(await reminders()).toMatchObject([{ status: 'scheduled', scheduledAt: new Date(closing(days) - DAY) }]);
  it('when a deadline is extended after it had passed', async () => {
    await set();
    await deliverDueNotifications(new Date(closing(12) + 1000));
    expect(await reminders()).toMatchObject([{ status: 'cancelled' }]);
    await moveDeadline(18);
    await waiting(18);
  });
  it('when an administrator reopens a listing', async () => {
    const { id } = await byTitle('Fixture Hack 2027');
    await set();
    await changeListing('admin', id, { action: 'close' });
    await deliverDueNotifications(NOW);
    await changeListing('admin', id, { action: 'reopen' });
    await waiting(12);
  });
  it('when a student turns reminders off and on again', async () => {
    await saveProfile('asha', PROFILE);
    await set();
    await saveProfile('asha', { ...PROFILE, remindersEnabled: false });
    expect(await reminders()).toMatchObject([{ status: 'cancelled' }]);
    await saveProfile('asha', PROFILE);
    await waiting(12);
  });
  it('when a stage was changed to rejected by mistake', async () => {
    await set();
    const { id } = await trackApplication('asha', (await byTitle('Fixture Hack 2027')).id, 'applied');
    await updateApplication('asha', id, { status: 'rejected' });
    expect(await reminders()).toMatchObject([{ status: 'cancelled' }]);
    await updateApplication('asha', id, { status: 'applied' });
    await waiting(12);
  });
  it('but not while the application has ended', async () => {
    await set();
    const { id } = await trackApplication('asha', (await byTitle('Fixture Hack 2027')).id, 'applied');
    await updateApplication('asha', id, { status: 'withdrawn' });
    await moveDeadline(18);
    expect(await reminders()).toMatchObject([{ status: 'cancelled' }]);
  });
});

describe('a new timezone', () => {
  it('moves reminders set for nine in the morning', async () => {
    const o = await add('Date Only Role', { deadlineKind: 'date_only', deadlineOn: addDays(today, 10), expiresAt: later(11 * DAY) });
    await saveProfile('asha', PROFILE);
    await setReminders('asha', o.id, [24]);
    await saveProfile('asha', { ...PROFILE, timezone: 'America/New_York' });
    expect(await reminders()).toMatchObject([{ scheduledAt: zonedToInstant(addDays(today, 9), '09:00', 'America/New_York') }]);
  });
});

describe('corrections by an administrator survive the next sync', () => {
  it('in the address, the search words and the expiry', async () => {
    await w.sync('fx-greenhouse', NOW);
    const { id } = await byTitle('Machine Learning Intern');
    await changeListing('admin', id, { action: 'edit', fields: { officialUrl: 'https://careers.fixture.example/ml', category: 'research' } });
    w.write((f) => { f.greenhouse.jobs[0]!.content += '&lt;p&gt;A new paragraph.&lt;/p&gt;'; });
    await w.sync('fx-greenhouse', later(1000));
    const row = (await db().select().from(opportunities).where(eq(opportunities.id, id)))[0]!;
    expect(row).toMatchObject({ officialUrl: 'https://careers.fixture.example/ml', canonicalUrl: canonicalizeUrl('https://careers.fixture.example/ml'), category: 'research' });
    expect(row.searchText).toContain('Research');
  });
});

describe('possible duplicates inside one employer', () => {
  it('flags the same title twice, not two different jobs with similar words', async () => {
    const post = (id: number, title: string) => ({ id, title, absolute_url: `https://job-boards.greenhouse.io/fixturelabs/jobs/${id}`, updated_at: null, application_deadline: null, location: { name: 'Pune' }, content: '&lt;p&gt;Work with our team on things that matter to many people every day.&lt;/p&gt;' });
    w.write((f) => { f.greenhouse.jobs = [post(301, 'Product Operations Management Intern'), post(302, 'Product Strategy Management Intern'), post(303, 'Growth Intern'), post(304, 'Intern - Growth')] as never; });
    await w.sync('fx-greenhouse', NOW);
    const pairs = await db().select().from(duplicateCandidates);
    const growth = [(await byTitle('Growth Intern')).id, (await byTitle('Intern - Growth')).id].sort();
    expect(pairs.map((p) => [p.leftId, p.rightId])).toEqual([growth]);
  });
});

describe('merging duplicates', () => {
  const merge = async () => {
    const [keep, drop] = [await add('Kept Role'), await add('Dropped Role', { skills: ['Rust'] })];
    const [leftId, rightId] = [keep.id, drop.id].sort() as [string, string];
    const [pair] = await db().insert(duplicateCandidates).values({ leftId, rightId, score: '0.900', reasons: [] }).returning();
    await resolveDuplicate('admin', pair!.id, { action: 'merge', keepId: keep.id });
    return keep;
  };
  it('keeps the old address working', async () => { const keep = await merge(); expect(await getListing('dropped-role')).toMatchObject({ id: keep.id, slug: 'kept-role' }); });
  it('makes the added facts searchable', async () => { await merge(); expect(await titles({ q: 'rust' })).toContain('Kept Role'); });
});

describe('filters match whole facts, not fragments of words', () => {
  beforeEach(async () => {
    await add('Web Role', { skills: ['HTML', 'JavaScript'], countries: ['IN'], city: 'Bengaluru', locationText: 'Bangalore', searchText: 'business industry html' });
    await add('Model Role', { skills: ['Machine learning', 'Java', 'C++'], countries: ['US'], city: 'Palo Alto', locationText: 'Palo Alto, CA' });
    await add('Down Under Role', { skills: ['Go'], countries: ['AU'], city: 'Sydney', locationText: 'Sydney, Australia' });
  });
  it.each([['ML', ['Model Role']], ['Java', ['Model Role']], ['js', ['Web Role']], ['C', []], ['Go', ['Down Under Role']], ['c++', ['Model Role']], ['machine', ['Model Role']]])('skill %s', async (skill, expected) => expect((await titles({ skill, category: 'internship' })).sort()).toEqual(expected));
  it.each([['US', ['Model Role']], ['India', ['Web Role']], ['Bengaluru', ['Web Role']], ['bangalore', ['Web Role']], ['Australia', ['Down Under Role']], ['Aus', []], ['Sydn', ['Down Under Role']]])('place %s', async (place, expected) => expect(await titles({ place, category: 'internship' })).toEqual(expected));
});

describe('search', () => {
  beforeEach(async () => {
    await add('Python Developer Intern', { skills: ['Python'], participationMode: 'remote', compensationType: 'paid', searchText: 'Internship intern Python software' });
    await add('Compiler Intern', { skills: ['C++'], participationMode: 'onsite', searchText: 'Internship intern C++', description: 'No remote option. We use Python too.' });
    await add('Cooking Intern', { searchText: 'Internship intern', description: 'Vitamin C is good.' });
  });
  it('reads "remote" as a way of working', async () => expect(await titles({ q: 'remote python intern' })).toEqual(['Python Developer Intern']));
  it('reads "paid" as pay', async () => expect(await titles({ q: 'paid intern' })).toEqual(['Python Developer Intern']));
  it('does not lose the plus signs of C++', async () => expect(await titles({ q: 'c++' })).toEqual(['Compiler Intern']));
  it('corrects a typo and says so', async () => {
    const r = await find({ q: 'pyhton developr' });
    expect(r.notice).toEqual({ kind: 'corrected', to: 'python developer' });
    expect(r.items.map((l) => l.title)).toEqual(['Python Developer Intern']);
  });
  it('falls back to some of the words and says so', async () => {
    const r = await find({ q: 'compiler intern reykjavik' });
    expect(r.notice).toEqual({ kind: 'partial' });
    expect(r.items[0]!.title).toBe('Compiler Intern');
  });
  it('keeps filters while falling back', async () => expect((await find({ q: 'compiler reykjavik', mode: 'remote' })).total).toBe(0));
  it('has no notice for an ordinary search', async () => expect((await find({ q: 'compiler' })).notice).toBeNull());
  it('finds nothing for nonsense', async () => expect(await find({ q: 'zzzzqqq' })).toMatchObject({ total: 0, notice: null }));
});

describe('similar opportunities', () => {
  it('leaves out roles the student is ruled out of', async () => {
    const self = await add('One Role', { subcategory: 'software' });
    await add('Open Role', { subcategory: 'software' });
    await add('PhD Role', { subcategory: 'software', educationLevels: ['phd'] });
    await saveProfile('asha', PROFILE);
    const l = (await getListing(self.slug))!;
    expect((await similarListings(l)).map((x) => x.title)).toContain('PhD Role');
    const mine = (await similarListings(l, (await getProfile('asha')).profile)).map((x) => x.title);
    expect(mine).toContain('Open Role');
    expect(mine).not.toContain('PhD Role');
  });
});

describe('saved searches', () => {
  it('counts only listings found since the student last looked', async () => {
    await add('Old Python Intern', { skills: ['Python'], firstDiscoveredAt: later(-DAY) });
    await saveSearch('asha', 'skill=Python&page=2');
    expect(await listSearches('asha')).toMatchObject([{ name: 'Skill: Python', href: '/opportunities?skill=Python', fresh: 0 }]);
    await add('New Python Intern', { skills: ['Python'], firstDiscoveredAt: later(DAY) });
    const [s] = await listSearches('asha');
    expect(s!.fresh).toBe(1);
    await markSearchSeen('asha', s!.id, later(2 * DAY));
    expect((await listSearches('asha'))[0]!.fresh).toBe(0);
  });
  it('are private to each student', async () => {
    await saveSearch('asha', 'skill=Python');
    expect(await listSearches('ben')).toEqual([]);
    const [s] = await listSearches('asha');
    await expect(deleteSearch('ben', s!.id)).rejects.toMatchObject({ status: 404 });
    await expect(markSearchSeen('ben', s!.id)).rejects.toMatchObject({ status: 404 });
  });
  it('are saved once, and only when there is something to search for', async () => {
    await saveSearch('asha', 'q=ml&region=india');
    await saveSearch('asha', 'region=india&q=ml&sort=newest');
    expect(await listSearches('asha')).toHaveLength(1);
    await expect(saveSearch('asha', 'sort=newest')).rejects.toMatchObject({ status: 400 });
  });
  it('are part of the data a student can download', async () => { await saveSearch('asha', 'q=ml'); expect((await exportAccount('asha')).searches).toHaveLength(1); });
  it('can be removed', async () => { await saveSearch('asha', 'q=ml'); await deleteSearch('asha', (await listSearches('asha'))[0]!.id); expect(await listSearches('asha')).toEqual([]); });
});
