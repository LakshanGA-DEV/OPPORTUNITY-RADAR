import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { searchQuery } from '@/contracts';
import { closeDb, db } from '@/db/client';
import { profiles } from '@/db/schema';
import { addDays } from '@/lib/dates';
import { datedListings, getListing, searchListings, similarListings } from '@/server/listings';
import { applicationsCsv, getProfile, saveProfile, trackApplication, updateApplication } from '@/server/student';
import { addUser, reset, world } from './helpers';

const NOW = new Date();
const today = NOW.toISOString().slice(0, 10);

beforeEach(async () => {
  await reset();
  const w = world(NOW);
  for (const id of ['fx-registry', 'fx-greenhouse', 'fx-lever', 'fx-ashby']) await w.sync(id, NOW);
  await addUser('asha');
  await saveProfile('asha', { name: 'Asha', country: 'IN', region: null, city: null, university: null, course: null, educationLevel: 'bachelors', graduationYear: 2029, programYears: 4, isAdult: true, skills: ['Python'], interests: ['ai_ml'], preferredCategories: [], preferredLocations: [], remotePreference: 'any', timezone: 'Asia/Kolkata', remindersEnabled: true, reminderHours: [24] });
});
afterAll(closeDb);

describe('hiding what a profile rules out', () => {
  const titles = async (q: Record<string, string>) => (await searchListings(searchQuery.parse(q), (await getProfile('asha')).profile)).items.map((l) => l.title);
  it.each(['relevance', 'deadline', 'newest'])('works when sorted by %s', async (sort) => {
    expect(await titles({ sort })).toContain('Fixture Summer Research');
    const kept = await titles({ sort, eligible: '1' });
    expect(kept).not.toContain('Fixture Summer Research'); // needs three completed years
    expect(kept).toContain('Fixture Hack 2027');
  });
  it('counts only what is left', async () => {
    const all = await searchListings(searchQuery.parse({}), (await getProfile('asha')).profile);
    const kept = await searchListings(searchQuery.parse({ eligible: '1' }), (await getProfile('asha')).profile);
    expect(kept.total).toBe(all.total - all.items.filter((l) => l.recommendation!.eligibility.verdict === 'not_eligible').length);
  });
  it('is ignored without a profile', async () => expect((await searchListings(searchQuery.parse({ eligible: '1' }), null)).total).toBe((await searchListings(searchQuery.parse({}), null)).total));
});

describe('best match for a search', () => {
  it('puts roles the student cannot apply for after the ones they can', async () => {
    const w = world(NOW);
    w.write((f) => { f.greenhouse.jobs.push({ id: 201, title: 'Machine Learning Intern (PhD), Machine Learning', absolute_url: 'https://job-boards.greenhouse.io/fixturelabs/jobs/201', updated_at: null, application_deadline: new Date(NOW.getTime() + 86_400_000).toISOString(), location: { name: 'Pune' }, content: 'Currently pursuing a PhD in machine learning.' }); });
    await w.sync('fx-greenhouse', new Date(NOW.getTime() + 1000));
    const profile = (await getProfile('asha')).profile;
    const run = async (p: typeof profile | null) => (await searchListings(searchQuery.parse({ q: 'machine learning' }), p)).items.map((l) => l.title);
    const phd = 'Machine Learning Intern (PhD), Machine Learning';
    expect(await run(null)).toEqual([phd, 'Machine Learning Intern']);
    expect(await run(profile)).toEqual(['Machine Learning Intern', phd]);
    // Asking for one by its full name still finds it first.
    expect((await searchListings(searchQuery.parse({ q: phd }), profile)).items[0]!.title).toBe(phd);
  });
});

describe('similar listings', () => {
  it('offers current listings of the same type, never the one being read', async () => {
    const all = (await searchListings(searchQuery.parse({ category: 'internship' }), null)).items;
    const self = all.find((l) => l.title === 'Machine Learning Intern')!;
    const similar = await similarListings((await getListing(self.slug))!);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.length).toBeLessThanOrEqual(4);
    expect(similar.every((l) => l.category === 'internship' && l.id !== self.id && l.availability !== 'expired')).toBe(true);
  });
});

describe('calendar of all listings', () => {
  it('returns everything dated in a month, however far ahead', async () => {
    const month = addDays(today, 12).slice(0, 7);
    expect((await datedListings(month)).map((l) => l.title)).toContain('Fixture Hack 2027');
    expect(await datedListings('2040-01')).toEqual([]);
  });
});

describe('tracker spreadsheet', () => {
  it('has one row for each application with its notes', async () => {
    const hack = (await searchListings(searchQuery.parse({ q: 'Fixture Hack' }), null)).items[0]!;
    const { id } = await trackApplication('asha', hack.id, 'interested');
    await updateApplication('asha', id, { notes: '=1+1', nextAction: 'Write the idea' });
    const csv = await applicationsCsv('asha', 'Asia/Kolkata');
    expect(csv.split('\r\n')[0]).toBe('\uFEFF"Title","Organization","Type","Stage","Deadline","Applied on","Next step","Do it by","Notes","Official page"');
    expect(csv).toContain('"Fixture Hack 2027","Fixture University","Hackathon or contest","Interested"');
    expect(csv).toContain('"Write the idea"');
    expect(csv).toContain('"\'=1+1"');
  });
  it('shows another student nothing', async () => {
    await addUser('ben');
    await db().select().from(profiles);
    expect((await applicationsCsv('ben', 'Asia/Kolkata')).split('\r\n').filter(Boolean)).toHaveLength(1);
  });
});
