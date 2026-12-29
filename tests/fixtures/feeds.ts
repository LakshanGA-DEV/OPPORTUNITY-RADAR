import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { SourceDefinition } from '@/ingest/types';

/**
 * Invented feeds in the documented shape of each API. The organizations do not exist and every name
 * starts with "Fixture", so this data can never be mistaken for a live listing.
 */
export const NOW = new Date('2027-01-10T06:00:00Z');
const day = (base: Date, n: number) => new Date(base.getTime() + n * 86_400_000).toISOString().slice(0, 10);

const encode = (html: string) => html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function fixtureFeeds(now: Date) {
  return {
    greenhouse: {
      jobs: [
        { id: 101, title: 'Machine Learning Intern', absolute_url: 'https://job-boards.greenhouse.io/fixturelabs/jobs/101?gh_src=abc', updated_at: '2026-12-01T10:00:00-05:00', application_deadline: null, location: { name: 'Bengaluru, Karnataka, India' }, content: encode('<h2>About</h2><p>Build models with <strong>Python</strong> &amp; PyTorch.</p><ul><li>Currently pursuing a Bachelor\'s or Master\'s degree in Computer Science.</li><li>Monthly stipend of ₹40,000.</li></ul><script>alert(1)</script>') },
        { id: 102, title: 'Software Engineering Intern', absolute_url: 'https://job-boards.greenhouse.io/fixturelabs/jobs/102', updated_at: null, application_deadline: new Date(now.getTime() + 9 * 86_400_000).toISOString(), location: { name: 'London, United Kingdom' }, content: encode('<p>You must be graduating in 2028 or later. You must have the right to work in the UK.</p>') },
        { id: 103, title: 'Internal Tools Engineer', absolute_url: 'https://job-boards.greenhouse.io/fixturelabs/jobs/103', location: { name: 'Pune' }, content: '' },
        { id: 104, title: 'Internship Program Manager', absolute_url: 'https://job-boards.greenhouse.io/fixturelabs/jobs/104', location: { name: 'Pune' }, content: '' },
        { id: 105, title: 'Design Intern', absolute_url: 'javascript:alert(1)', location: { name: 'Pune' }, content: '' },
      ],
    },
    lever: [
      { id: 'lv-1', text: 'Data Analyst Intern', hostedUrl: 'https://jobs.lever.co/fixtureworks/lv-1', applyUrl: 'https://jobs.lever.co/fixtureworks/lv-1/apply', country: 'IN', workplaceType: 'remote', categories: { location: 'Chennai, Tamil Nadu', commitment: 'Internship' }, description: '<div>Use SQL daily.</div>', lists: [{ text: 'You have', content: '<li>SQL</li><li>Excel, Tableau</li>' }], salaryRange: { min: 20000, max: 25000, currency: 'INR', interval: 'per-month-salary' } },
      { id: 'lv-2', text: 'Senior Data Analyst', hostedUrl: 'https://jobs.lever.co/fixtureworks/lv-2', categories: { location: 'Chennai', commitment: 'Full-time' } },
    ],
    ashby: { jobs: [
      { id: 'as-1', title: 'Platform Trainee', employmentType: 'Intern', isListed: true, jobUrl: 'https://jobs.ashbyhq.com/fixtureco/as-1', applyUrl: 'https://jobs.ashbyhq.com/fixtureco/as-1/application', workplaceType: 'Hybrid', location: 'Hyderabad', descriptionHtml: '<p>Ship code.</p>', compensation: { compensationTierSummary: '₹30K per month' } },
      { id: 'as-2', title: 'Secret Intern', employmentType: 'Intern', isListed: false, jobUrl: 'https://jobs.ashbyhq.com/fixtureco/as-2' },
    ] },
    codeforces: { status: 'OK', result: [
      { id: 9001, name: 'Fixture Round 1 (Div. 2)', type: 'CF', phase: 'BEFORE', durationSeconds: 7200, startTimeSeconds: Math.floor(now.getTime() / 1000) + 2 * 86_400 },
      { id: 9002, name: 'Fixture Round 2 (Div. 2)', type: 'ICPC', phase: 'BEFORE', durationSeconds: 9000, startTimeSeconds: Math.floor(now.getTime() / 1000) + 4 * 86_400 },
      { id: 9000, name: 'Fixture Finished Round', type: 'CF', phase: 'FINISHED', durationSeconds: 7200, startTimeSeconds: Math.floor(now.getTime() / 1000) - 86_400 },
    ] },
    conferences: [
      { name: 'Fixture DevConf India', url: 'https://fixture-devconf.example/', startDate: day(now, 40), endDate: day(now, 41), city: 'Bangalore', country: 'India', online: false, locales: 'EN' },
      { name: 'Fixture Conf Abroad', url: 'https://fixture-abroad.example/', startDate: day(now, 40), endDate: day(now, 41), city: 'Oslo', country: 'Norway', online: false, locales: 'EN' },
      { name: 'Fixture Impossible Conf', url: 'https://fixture-bad.example/', startDate: day(now, 40), endDate: day(now, 30), city: 'Pune', country: 'India', online: false, locales: 'EN' },
    ],
    registry: [
      { id: 'fixture-hack', title: 'Fixture Hack 2027', organization: 'Fixture University', category: 'hackathon', subcategory: 'hackathon', summary: 'An invented hackathon used only by the automated tests.', officialUrl: 'https://hack.fixture.example/', applicationUrl: 'https://fixture-hack.devfolio.co/', checkedAt: now.toISOString(), evidence: ['https://hack.fixture.example/'], state: 'open', timezone: 'Asia/Kolkata', deadline: { date: day(now, 12), time: '23:59' }, event: { start: day(now, 20), end: day(now, 21) }, location: { text: 'Chennai, India', city: 'Chennai', region: 'Tamil Nadu', countries: ['IN'] }, mode: 'onsite', eligibility: { scope: 'countries', countries: ['IN'], levels: ['bachelors'], complete: true }, compensation: { type: 'not_applicable' }, fee: { status: 'free', details: 'No fee.' }, team: { min: 2, max: 4 }, documents: ['Idea summary'] },
      { id: 'fixture-date-only', title: 'Fixture Summer Research', organization: 'Fixture Institute', category: 'research', subcategory: 'research', summary: 'An invented research program with a date-only deadline.', officialUrl: 'https://research.fixture.example/apply', applicationUrl: 'https://research.fixture.example/apply', checkedAt: now.toISOString(), evidence: ['https://research.fixture.example/apply'], state: 'open', deadline: { date: day(now, 20) }, mode: 'onsite', eligibility: { scope: 'global', levels: ['bachelors', 'masters'], minYearsCompleted: 3, yearsCompletedBy: 2027 }, compensation: { type: 'paid' } },
      { id: 'fixture-expired', title: 'Fixture Old Fellowship', organization: 'Fixture Institute', category: 'research', subcategory: 'research', summary: 'An invented fellowship whose deadline has already passed.', officialUrl: 'https://old.fixture.example/', applicationUrl: null, checkedAt: now.toISOString(), evidence: ['https://old.fixture.example/'], state: 'open', deadline: { date: day(now, -5) }, eligibility: {} },
      { id: 'fixture-ambassador', title: 'Fixture Campus Ambassadors', organization: 'Fixture Tools', category: 'ambassador', subcategory: 'other', summary: 'An invented ambassador program that is open all year.', officialUrl: 'https://ambassadors.fixture.example/', applicationUrl: 'https://ambassadors.fixture.example/', checkedAt: now.toISOString(), evidence: ['https://ambassadors.fixture.example/'], state: 'open', rolling: true, eligibility: {}, beginnerFriendly: true },
    ] as Record<string, unknown>[],
  };
}
export type FixtureFeeds = ReturnType<typeof fixtureFeeds>;

const base = { homepage: 'https://fixture.example', permissionNote: 'Fixture', documentationUrl: null, syncIntervalMinutes: 720, staleAfterHours: 72, isOfficial: true, retrievalMethod: 'Fixture' };
export const FIXTURE_SOURCES: SourceDefinition[] = [
  { ...base, id: 'fx-greenhouse', name: 'Fixture Labs careers', sourceType: 'employer_feed', adapter: 'greenhouse', config: { board: 'fixturelabs', organization: 'Fixture Labs' } },
  { ...base, id: 'fx-lever', name: 'Fixture Works careers', sourceType: 'employer_feed', adapter: 'lever', config: { board: 'fixtureworks', organization: 'Fixture Works' } },
  { ...base, id: 'fx-ashby', name: 'Fixture Co careers', sourceType: 'employer_feed', adapter: 'ashby', config: { board: 'fixtureco', organization: 'Fixture Co' } },
  { ...base, id: 'fx-codeforces', name: 'Fixture contests', sourceType: 'contest_platform', adapter: 'codeforces', config: {} },
  { ...base, id: 'fx-conferences', name: 'Fixture conferences', sourceType: 'open_dataset', isOfficial: false, adapter: 'conferences', config: { topics: ['general'], countries: ['IN'] }, staleAfterHours: 336 },
  { ...base, id: 'fx-registry', name: 'Fixture registry', sourceType: 'reviewed_registry', adapter: 'registry', config: { file: 'programs.json' }, staleAfterHours: 336 },
  { ...base, id: 'community', name: 'Student submissions', sourceType: 'community', isOfficial: false, adapter: 'manual', config: {}, manual: true },
];

/** Writes the feeds as a snapshot directory that SnapshotTransport can replay. */
export function writeFixtures(dir: string, now: Date, change?: (feeds: FixtureFeeds) => void) {
  const feeds = fixtureFeeds(now);
  change?.(feeds);
  mkdirSync(dir, { recursive: true });
  const year = now.getUTCFullYear();
  const files: [string, string, unknown][] = [
    ['https://boards-api.greenhouse.io/v1/boards/fixturelabs/jobs?content=true', 'greenhouse.json', feeds.greenhouse], ['https://api.lever.co/v0/postings/fixtureworks?mode=json', 'lever.json', feeds.lever],
    ['https://api.ashbyhq.com/posting-api/job-board/fixtureco?includeCompensation=true', 'ashby.json', feeds.ashby], ['https://codeforces.com/api/contest.list?gym=false', 'codeforces.json', feeds.codeforces],
    // The adapter reads this year's list and, late in the year, next year's as well.
    ...[year, year + 1].map((y): [string, string, unknown] => [`https://raw.githubusercontent.com/tech-conferences/conference-data/main/conferences/${y}/general.json`, 'conferences.json', feeds.conferences]),
  ];
  for (const [, file, body] of files) writeFileSync(path.join(dir, file), JSON.stringify(body));
  writeFileSync(path.join(dir, 'programs.json'), JSON.stringify(feeds.registry));
  writeFileSync(path.join(dir, 'index.json'), JSON.stringify(files.map(([url, file]) => ({ url, file, fetchedAt: now.toISOString() }))));
}
