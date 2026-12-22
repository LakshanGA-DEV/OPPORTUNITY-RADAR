import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ADAPTERS } from '@/ingest/adapters';
import { compareListings, organizationKey, type Comparable } from '@/ingest/dedupe';
import { isInternship, parsePlace, requirementsIn, skillsIn, subcategoryOf } from '@/ingest/extract';
import { htmlToText } from '@/ingest/text';
import { LiveTransport, parseRetryAfter, SnapshotTransport } from '@/ingest/transport';
import { rejectReason } from '@/ingest/pipeline';
import { canonicalizeUrl, safeHttpUrl, siteOf } from '@/lib/url';
import { listingWarnings } from '@/lib/warnings';
import { FIXTURE_SOURCES, NOW, writeFixtures } from '../fixtures/feeds';

describe('text', () => {
  it('removes markup and scripts but keeps structure', () => expect(htmlToText('<h2>Role</h2><p>A &amp; B</p><ul><li>One</li><li>Two</li></ul><script>bad()</script>')).toBe('Role\n\nA & B\n• One\n• Two'));
  it('strips invisible direction characters', () => expect(htmlToText('safe\u202Etxt\u200B')).toBe('safetxt'));
  it('returns null for empty input', () => expect(htmlToText('<p> </p>')).toBeNull());
});

describe('role detection', () => {
  it.each([['Software Engineer, Intern', true], ['Summer Internship 2027', true], ['Internal Tools Engineer', false], ['International Sales Lead', false], ['Internship Program Manager', false], ['Product Management Intern', true]])('%s: %s', (t, ok) => expect(isInternship(t)).toBe(ok));
  it('trusts the feed’s own employment type', () => expect(isInternship('Platform Trainee', 'Intern')).toBe(true));
  it.each([['Machine Learning Intern', 'ai_ml'], ['Software Engineering Intern', 'software'], ['Security Researcher - Intern', 'security'], ['Data Science Intern', 'data'], ['Talent Acquisition Intern', 'business'], ['Zookeeper Intern', 'other']])('%s is %s', (t, s) => expect(subcategoryOf(t)).toBe(s));
});

describe('places', () => {
  it('normalizes Indian city names', () => expect(parsePlace('Bangalore, Karnataka')).toMatchObject({ city: 'Bengaluru', region: 'Karnataka', countries: ['IN'] }));
  it('keeps every country of a multi-location role', () => expect(parsePlace('San Francisco, California; Vancouver, Canada').countries.sort()).toEqual(['CA', 'US']));
  it('does not read a list of cities as a region', () => expect(parsePlace('San Francisco, New York City, Seattle').region).toBeNull());
  it('records no country it cannot support', () => expect(parsePlace('Remote').countries).toEqual([]));
  it('handles a missing location', () => expect(parsePlace(null)).toEqual({ locationText: null, city: null, region: null, countries: [] }));
});

describe('requirements', () => {
  it('reads a graduation range', () => expect(requirementsIn('Intern', 'You will graduate in fall 2027 or spring 2028 with a degree in Computer Science.')).toMatchObject({ gradYearMin: 2027, gradYearMax: 2028 }));
  it('leaves "or later" open-ended', () => expect(requirementsIn('Intern', 'Students graduating in 2028 or later.')).toMatchObject({ gradYearMin: 2028, gradYearMax: null }));
  it('does not mistake a heading for pay', () => expect(requirementsIn('Intern', 'Pay Range Transparency').compensationSentence).toBeNull());
  it('recognizes unpaid roles', () => expect(requirementsIn('Intern', 'This is an unpaid internship.').unpaid).toBe(true));
  it('invents nothing from silence', () => expect(requirementsIn('Intern', 'Come and build things.')).toEqual({ educationLevels: [], gradYearMin: null, gradYearMax: null, eligibilityNotes: null, workAuthorization: null, experienceRequirements: null, duration: null, compensationSentence: null, unpaid: false }));
  it('does not read ordinary verbs as skills', () => expect(skillsIn('You excel at teamwork, react to change and go further.')).toEqual([]));
});

describe('urls', () => {
  it('gives one spelling per page', () => expect(canonicalizeUrl('http://www.Example.com/jobs/1/?utm_source=x&b=2&a=1&gh_src=z#top')).toBe('https://example.com/jobs/1?a=1&b=2'));
  it('keeps parameters that identify a job', () => expect(canonicalizeUrl('https://stripe.com/jobs/search?gh_jid=1')).not.toBe(canonicalizeUrl('https://stripe.com/jobs/search?gh_jid=2')));
  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://a.b', 'https://user:pw@a.b', 'nope'])('refuses %s', (u) => expect(safeHttpUrl(u)).toBeNull());
  it('knows two-part suffixes', () => expect(siteOf('https://coers.iitm.ac.in/x')).toBe('iitm.ac.in'));
});

describe('duplicates', () => {
  const a: Comparable = { title: 'Fixture Hack 2027', organization: 'Fixture University', category: 'hackathon', officialUrl: 'https://hack.fixture.example/', applicationUrl: null, countries: ['IN'], city: 'Chennai', deadlineOn: '2027-01-20', eventStart: '2027-02-01', description: null };
  it('merges the same page written differently', () => expect(compareListings(a, { ...a, officialUrl: 'http://www.hack.fixture.example?utm_source=mlh' }).certain).toBe(true));
  it('merges when every identifying fact agrees', () => expect(compareListings(a, { ...a, organization: 'Fixture University Ltd', officialUrl: 'https://other.example/x' }).certain).toBe(true));
  it('never merges on a similar title alone', () => expect(compareListings(a, { ...a, organization: 'Someone Else', officialUrl: 'https://z.example', deadlineOn: null, eventStart: null }).certain).toBe(false));
  it('keeps numbered rounds and years apart', () => {
    expect(compareListings({ ...a, title: 'Round 1143 (Div. 3)' }, { ...a, title: 'Round 1144 (Div. 3)' }).certain).toBe(false);
    expect(compareListings(a, { ...a, title: 'Fixture Hack 2026' }).certain).toBe(false);
  });
  it('keeps the same role in two cities apart', () => expect(compareListings(a, { ...a, city: 'Pune', officialUrl: 'https://x.example' }).certain).toBe(false));
  it('will not merge the same page when dates disagree', () => expect(compareListings(a, { ...a, deadlineOn: '2027-01-25' })).toMatchObject({ certain: false }));
  it('is symmetric', () => { const b = { ...a, title: 'Fixture Hackathon', city: null }; expect(compareListings(a, b).score).toBeCloseTo(compareListings(b, a).score); });
  it('ignores legal suffixes', () => expect(organizationKey('Acme Technologies Pvt. Ltd.')).toBe('acme'));
});

describe('warnings', () => {
  const ok = { category: 'internship', feeStatus: 'not_specified', feeDetails: null, officialUrl: 'https://acme.example/jobs', applicationUrl: 'https://jobs.lever.co/acme/1', verificationStatus: 'verified' };
  it('says nothing about an ordinary listing', () => expect(listingWarnings(ok)).toEqual([]));
  it.each([['fee', { feeStatus: 'paid' }], ['short_link', { applicationUrl: 'https://bit.ly/x' }], ['other_site', { applicationUrl: 'https://forms.unknown.example/a' }], ['insecure', { applicationUrl: 'http://acme.example/a' }], ['unverified_domain', { verificationStatus: 'community_submitted' }], ['guarantee', { description: 'Guaranteed placement!' }]])('flags %s', (code, change) => expect(listingWarnings({ ...ok, ...change }).map((w) => w.code)).toContain(code));
  it('never calls an organization fraudulent', () => expect(JSON.stringify(listingWarnings({ ...ok, feeStatus: 'paid', applicationUrl: 'http://bit.ly/x', verificationStatus: 'community_submitted', description: 'guaranteed job' }))).not.toMatch(/fraud|scam|fake/i));
});

describe('adapters', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'radar-unit-'));
  beforeAll(() => { writeFixtures(dir, NOW); process.env.REGISTRY_DIR = dir; });
  const run = (id: string) => { const s = FIXTURE_SOURCES.find((x) => x.id === id)!; return ADAPTERS[s.adapter]!.run(s, new SnapshotTransport(dir), NOW); };

  it('Greenhouse: keeps internships, decodes text and rejects unsafe links', async () => {
    const r = await run('fx-greenhouse');
    expect(r).toMatchObject({ received: 5, rejected: [{ externalId: '105' }] });
    expect(r.items.map((i) => i.title)).toEqual(['Machine Learning Intern', 'Software Engineering Intern']);
    expect(r.items[0]).toMatchObject({ city: 'Bengaluru', countries: ['IN'], subcategory: 'ai_ml', educationLevels: ['bachelors', 'masters'], compensationType: 'paid', deadlineKind: 'not_confirmed', feeStatus: 'not_specified', eligibilityScope: 'unspecified', openEvidence: 'open' });
    expect(r.items[0]!.description).not.toMatch(/<|alert/);
    expect(r.items[1]).toMatchObject({ deadlineKind: 'exact', gradYearMin: 2028, gradYearMax: null, workAuthorization: expect.stringContaining('right to work') });
  });
  it('Lever: reads structured pay and lists', async () => {
    const [i] = (await run('fx-lever')).items;
    expect(i).toMatchObject({ participationMode: 'remote', compensationMin: '20000.00', compensationMax: '25000.00', compensationCurrency: 'INR', skills: ['SQL', 'Excel', 'Tableau'] });
  });
  it('Ashby: skips unlisted postings', async () => expect((await run('fx-ashby')).items.map((i) => i.externalId)).toEqual(['as-1']));
  it('Codeforces: keeps only contests that have not started', async () => expect((await run('fx-codeforces')).items).toHaveLength(2));
  it('Conferences: applies relevance and stays unverified', async () => {
    const r = await run('fx-conferences');
    expect(r.items.map((i) => [i.title, i.verificationStatus])).toEqual([['Fixture DevConf India', 'needs_verification']]);
    expect(r.rejected).toHaveLength(1);
  });
  it('Registry: turns local times into instants and keeps date-only deadlines as dates', async () => {
    const r = await run('fx-registry');
    expect(r.items.find((i) => i.externalId === 'fixture-hack')).toMatchObject({ deadlineKind: 'exact', deadlineAt: new Date('2027-01-22T18:29:00Z') });
    expect(r.items.find((i) => i.externalId === 'fixture-date-only')).toMatchObject({ deadlineKind: 'date_only', deadlineOn: '2027-01-30', deadlineAt: null });
  });
  it('reports a changed feed instead of returning nothing', async () => {
    const broken = { kind: 'snapshot' as const, requests: 0, get: async (url: string) => ({ url, body: '{"positions":[]}', retrievedAt: NOW }) };
    await expect(ADAPTERS.greenhouse!.run(FIXTURE_SOURCES[0]!, broken, NOW)).rejects.toThrow(/changed shape/);
    await expect(ADAPTERS.greenhouse!.run(FIXTURE_SOURCES[0]!, { ...broken, get: async (url) => ({ url, body: '<html>Blocked</html>', retrievedAt: NOW }) }, NOW)).rejects.toThrow(/Expected JSON/);
  });
  it('refuses impossible records', async () => {
    const item = (await run('fx-registry')).items[0]!;
    expect(rejectReason(item)).toBeNull();
    expect(rejectReason({ ...item, opensOn: '2027-03-01', deadlineOn: '2027-02-01' })).toMatch(/before applications open/);
    expect(rejectReason({ ...item, officialUrl: 'javascript:1' })).toMatch(/link/);
  });
});

describe('network rules', () => {
  const url = 'https://codeforces.com/api/contest.list?gym=false';
  const answer = (status: number, headers: Record<string, string> = {}, body = '{}') => new Response(body, { status, headers });
  const quick = async () => {};
  it('contacts only allowlisted https hosts', async () => {
    const fetcher = vi.fn();
    await expect(new LiveTransport(fetcher, quick).get('https://169.254.169.254/latest')).rejects.toThrow(/allowlist/);
    await expect(new LiveTransport(fetcher, quick).get('http://codeforces.com/x')).rejects.toThrow(/allowlist/);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('retries a server error, then succeeds', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(answer(502)).mockResolvedValueOnce(answer(200, {}, '{"ok":1}'));
    const t = new LiveTransport(fetcher, quick);
    expect((await t.get(url)).body).toBe('{"ok":1}');
    expect(t.requests).toBe(2);
  });
  it('stops after three attempts', async () => { const fetcher = vi.fn().mockImplementation(async () => answer(500)); await expect(new LiveTransport(fetcher, quick).get(url)).rejects.toThrow('HTTP 500'); expect(fetcher).toHaveBeenCalledTimes(3); });
  it('does not retry a refusal', async () => { const fetcher = vi.fn().mockResolvedValue(answer(403)); await expect(new LiveTransport(fetcher, quick).get(url)).rejects.toThrow('HTTP 403'); expect(fetcher).toHaveBeenCalledTimes(1); });
  it('waits as long as it is asked to', async () => {
    const wait = vi.fn(quick);
    await new LiveTransport(vi.fn().mockResolvedValueOnce(answer(429, { 'retry-after': '7' })).mockResolvedValueOnce(answer(200)), wait).get(url);
    expect(wait).toHaveBeenCalledWith(7000);
  });
  it('gives up when told to come back much later', async () => { const fetcher = vi.fn().mockResolvedValue(answer(429, { 'retry-after': '3600' })); await expect(new LiveTransport(fetcher, quick).get(url)).rejects.toThrow(/Rate limited/); expect(fetcher).toHaveBeenCalledTimes(1); });
  it('reads both forms of Retry-After', () => { expect(parseRetryAfter('5', NOW)).toBe(5000); expect(parseRetryAfter(new Date(NOW.getTime() + 9000).toUTCString(), NOW)).toBe(9000); expect(parseRetryAfter('soon', NOW)).toBeNull(); });
});
