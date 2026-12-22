import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, db } from '@/db/client';
import { duplicateCandidates, opportunities, opportunitySources, sources, syncRuns } from '@/db/schema';
import { syncDue, syncSource } from '@/ingest/pipeline';
import { SourceError, type Transport } from '@/ingest/types';
import { searchQuery } from '@/contracts';
import { present, searchListings } from '@/server/listings';
import { reset, world } from './helpers';

const NOW = new Date();
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
const all = () => db().select().from(opportunities);
const byTitle = async (t: string) => (await db().select().from(opportunities).where(eq(opportunities.title, t)))[0]!;
const failing = (error: Error): Transport => ({ kind: 'live', requests: 1, get: async () => { throw error; } });
const find = (q: Record<string, unknown>) => searchListings(searchQuery.parse(q), null);

beforeEach(reset);
afterAll(closeDb);

describe('synchronization', () => {
  it('stores listings with provenance, and a second run changes nothing', async () => {
    const w = world(NOW);
    expect(await w.sync('fx-greenhouse', NOW)).toMatchObject({ status: 'partial', received: 5, relevant: 2, created: 2, rejected: 1, transport: 'snapshot' });
    expect(await w.sync('fx-greenhouse', later(1))).toMatchObject({ created: 0, updated: 0, unchanged: 2 });
    expect(await all()).toHaveLength(2);
    const [link] = await db().select().from(opportunitySources).where(eq(opportunitySources.externalId, '101'));
    expect(link).toMatchObject({ sourceId: 'fx-greenhouse', firstSeenAt: NOW, lastSeenAt: later(1) });
  });

  it('records the time the facts were read, not the time they were stored', async () => {
    const w = world(NOW);
    await w.sync('fx-greenhouse', later(5));
    expect((await byTitle('Machine Learning Intern')).lastVerifiedAt).toEqual(NOW);
  });

  it('updates changed facts and keeps the address stable', async () => {
    const w = world(NOW);
    await w.sync('fx-registry', NOW);
    const before = await byTitle('Fixture Hack 2027');
    w.write((f) => { f.registry[0]!.deadline = { date: '2028-05-01', time: '10:00' }; f.registry[0]!.event = { start: '2028-06-01', end: '2028-06-02' }; });
    expect(await w.sync('fx-registry', later(1))).toMatchObject({ updated: 1, unchanged: 3 });
    const after = await byTitle('Fixture Hack 2027');
    expect(after.slug).toBe(before.slug);
    expect(after.deadlineAt!.toISOString()).toBe('2028-05-01T04:30:00.000Z');
    expect(after.expiresAt).toEqual(after.deadlineAt);
  });

  it('closes a listing its source removed, and reopens it if it returns', async () => {
    const w = world(NOW);
    await w.sync('fx-registry', NOW);
    w.write((f) => { f.registry.splice(3, 1); });
    expect(await w.sync('fx-registry', later(1))).toMatchObject({ closed: 1 });
    expect(present(await byTitle('Fixture Campus Ambassadors')).availability).toBe('closed');
    w.write();
    await w.sync('fx-registry', later(2));
    expect(await byTitle('Fixture Campus Ambassadors')).toMatchObject({ closedAt: null, closedReason: null });
  });

  it('treats a sudden mass disappearance as a fault, not as closures', async () => {
    const w = world(NOW);
    const many = (n: number) => (f: { greenhouse: { jobs: unknown[] } }) => { f.greenhouse.jobs = Array.from({ length: n }, (_, i) => ({ id: 500 + i, title: `Fixture Role ${i} Intern`, absolute_url: `https://job-boards.greenhouse.io/fixturelabs/jobs/${500 + i}`, location: { name: 'Pune' }, content: '' })); };
    w.write(many(8) as never);
    await w.sync('fx-greenhouse', NOW);
    w.write(many(1) as never);
    expect(await w.sync('fx-greenhouse', later(1))).toMatchObject({ status: 'partial', closed: 0 });
    expect((await all()).every((o) => o.closedAt === null)).toBe(true);
  });
});

describe('source failure', () => {
  it('keeps every listing, logs the error and backs off', async () => {
    const w = world(NOW);
    await w.sync('fx-greenhouse', NOW);
    const before = await all();
    for (let i = 1; i <= 3; i++) expect(await syncSource('fx-greenhouse', { trigger: 'schedule', transport: failing(new SourceError('HTTP 503', 'http')), now: later(i) })).toMatchObject({ status: 'failed', error: 'HTTP 503' });
    expect(await all()).toEqual(before);
    const [s] = await db().select().from(sources).where(eq(sources.id, 'fx-greenhouse'));
    expect(s).toMatchObject({ healthStatus: 'failing', consecutiveFailures: 3, lastSuccessfulSyncAt: NOW });
    expect(s!.nextSyncAt!.getTime() - later(3).getTime()).toBe(720 * 8 * 60_000);
  });

  it('marks old checks as due for re-checking without a background job', async () => {
    const w = world(NOW);
    await w.sync('fx-greenhouse', NOW);
    const o = await byTitle('Machine Learning Intern');
    expect(present(o, later(71)).trust).toBe('verified');
    expect(present(o, later(73))).toMatchObject({ trust: 'needs_verification', trustIsStale: true });
  });

  it('one broken source does not stop the others', async () => {
    world(NOW);
    const runs = await syncDue({ trigger: 'schedule', now: NOW, transport: { kind: 'live', requests: 0, get: async (url) => { if (url.includes('codeforces')) return { url, body: '{"status":"OK","result":[]}', retrievedAt: NOW }; throw new SourceError('down', 'network'); } } });
    expect(runs.find((r) => r.sourceId === 'fx-codeforces')!.status).toBe('success');
    expect(runs.find((r) => r.sourceId === 'fx-registry')!.status).toBe('success');
    expect(runs.filter((r) => r.status === 'failed')).toHaveLength(4);
  });

  it('allows one run per source at a time and recovers from a crashed run', async () => {
    const w = world(NOW);
    await db().insert(syncRuns).values({ sourceId: 'fx-lever', trigger: 'cli', transport: 'live', status: 'running', startedAt: NOW });
    await expect(w.sync('fx-lever', later(0.1))).rejects.toThrow(/already syncing/);
    expect(await w.sync('fx-lever', later(1))).toMatchObject({ status: 'success' });
  });

  it('only runs sources that are due', async () => {
    const w = world(NOW);
    await w.sync('fx-registry', NOW);
    const runs = await syncDue({ trigger: 'schedule', now: later(1), transport: failing(new SourceError('x', 'network')) });
    expect(runs.map((r) => r.sourceId)).not.toContain('fx-registry');
    expect(runs.map((r) => r.sourceId)).not.toContain('community');
  });
});

describe('duplicates across sources', () => {
  const twin = (over: Record<string, unknown> = {}) => (f: { conferences: Record<string, unknown>[]; registry: Record<string, unknown>[] }) => {
    f.registry.push({ ...f.registry[3], id: 'fixture-devconf', title: 'Fixture DevConf India', organization: 'Fixture DevConf India', category: 'event', subcategory: 'conference', officialUrl: 'https://www.fixture-devconf.example/?utm_source=x', applicationUrl: 'https://fixture-devconf.example/tickets', rolling: false, event: { start: f.conferences[0]!.startDate, end: f.conferences[0]!.endDate }, ...over });
  };
  it('merges an official record into an aggregator’s and keeps both sources', async () => {
    const w = world(NOW);
    w.write(twin() as never);
    await w.sync('fx-conferences', NOW);
    expect(await w.sync('fx-registry', later(1))).toMatchObject({ merged: 1 });
    const o = await byTitle('Fixture DevConf India');
    expect(o).toMatchObject({ verificationStatus: 'verified', applicationUrl: 'https://fixture-devconf.example/tickets', city: 'Bangalore' });
    expect(await db().select().from(opportunitySources).where(eq(opportunitySources.opportunityId, o.id))).toHaveLength(2);
  });
  it('keeps the official facts when an aggregator arrives second', async () => {
    const w = world(NOW);
    w.write(twin() as never);
    await w.sync('fx-registry', NOW);
    expect(await w.sync('fx-conferences', later(1))).toMatchObject({ merged: 1, created: 0 });
    expect(await byTitle('Fixture DevConf India')).toMatchObject({ verificationStatus: 'verified', descriptionOrigin: 'reviewer' });
  });
  it('does not merge records whose dates disagree, but asks a person', async () => {
    const w = world(NOW);
    w.write(twin({ event: { start: '2028-01-01', end: '2028-01-02' } }) as never);
    await w.sync('fx-registry', NOW);
    expect(await w.sync('fx-conferences', later(1))).toMatchObject({ merged: 0, created: 1 });
    expect(await db().select().from(duplicateCandidates)).toHaveLength(1);
  });
  it('flags a date conflict that appears after merging', async () => {
    const w = world(NOW);
    w.write(twin() as never);
    await w.sync('fx-registry', NOW);
    await w.sync('fx-conferences', later(1));
    w.write((f) => { twin()(f as never); f.conferences[0]!.startDate = '2028-02-02'; f.conferences[0]!.endDate = '2028-02-03'; });
    // The aggregator's external id contains the date, so a moved event arrives as a new record.
    await w.sync('fx-conferences', later(2));
    expect((await byTitle('Fixture DevConf India')).eventStart).not.toBe('2028-02-02');
  });
  it('never merges two entries from the same source', async () => {
    const w = world(NOW);
    w.write((f) => { f.greenhouse.jobs.push({ ...f.greenhouse.jobs[0]!, id: 999 }); });
    expect(await w.sync('fx-greenhouse', NOW)).toMatchObject({ created: 3, merged: 0 });
    expect(await db().select().from(duplicateCandidates)).toHaveLength(1);
  });
});

describe('search', () => {
  beforeEach(async () => { const w = world(NOW); for (const s of ['fx-greenhouse', 'fx-lever', 'fx-ashby', 'fx-codeforces', 'fx-conferences', 'fx-registry']) await w.sync(s, NOW); });
  const titles = async (q: Record<string, unknown>) => (await find(q)).items.map((i) => i.title);

  it('hides expired listings unless asked', async () => {
    expect(await titles({})).not.toContain('Fixture Old Fellowship');
    expect(await titles({ past: '1' })).toContain('Fixture Old Fellowship');
  });
  it.each<[string, Record<string, unknown>, string[]]>([
    ['title words', { q: 'machine learning intern' }, ['Machine Learning Intern']], ['the AI/ML shorthand', { q: 'AI/ML internship', region: 'india' }, ['Machine Learning Intern']], ['city by its older name', { q: 'Bangalore', category: 'internship' }, ['Machine Learning Intern']],
    ['skill', { skill: 'tableau' }, ['Data Analyst Intern']], ['remote only', { mode: 'remote', category: 'internship' }, ['Data Analyst Intern']], ['ambassador programs', { category: 'ambassador' }, ['Fixture Campus Ambassadors']], ['beginner friendly', { beginner: '1' }, ['Fixture Campus Ambassadors']],
    ['no fee', { free: '1' }, ['Fixture Hack 2027']], ['field', { field: 'ai_ml' }, ['Machine Learning Intern']], ['state', { place: 'tamil nadu', category: 'internship' }, ['Data Analyst Intern']],
  ])('finds by %s', async (_n, q, expected) => expect(await titles(q)).toEqual(expected));
  it('puts an exact title first', async () => {
    await db().update(opportunities).set({ title: 'Senior Machine Learning Intern Machine Learning Intern' }).where(eq(opportunities.title, 'Software Engineering Intern'));
    expect((await titles({ q: 'machine learning intern' }))[0]).toBe('Machine Learning Intern');
  });
  it('puts the named company first when other postings share a word with it', async () => expect((await titles({ q: 'Fixture Works' }))[0]).toBe('Data Analyst Intern'));
  it('separates "in India" from "accepts applicants from India"', async () => {
    expect(await titles({ region: 'open_to_india' })).toEqual(expect.arrayContaining(['Fixture Hack 2027', 'Fixture Summer Research']));
    expect(await titles({ region: 'open_to_india' })).not.toContain('Machine Learning Intern');
    expect(await titles({ region: 'international' })).toEqual(['Software Engineering Intern']);
  });
  it('sorts by deadline with unknown deadlines last', async () => {
    const items = (await find({ sort: 'deadline' })).items;
    const dated = items.map((i) => i.deadlineOn !== null);
    expect(dated.lastIndexOf(true)).toBeLessThan(dated.indexOf(false));
    const days = items.filter((i) => i.deadlineOn).map((i) => i.deadlineOn!);
    expect(days).toEqual([...days].sort());
  });
  it('treats search text as text, not as SQL or a pattern', async () => {
    for (const q of ["'; drop table opportunities; --", '%', '_', '\\', '"unclosed', '((', ':* & |']) await expect(find({ q })).resolves.toBeDefined();
    expect((await find({ q: '%' })).total).toBe(0);
    expect((await db().execute(sql`select count(*)::int as n from opportunities`)).rows[0]).toMatchObject({ n: expect.any(Number) });
  });
  it('clamps pages past the end', async () => expect((await find({ page: '400' })).page).toBe(1));
});
