import type { SourceDefinition } from './types';

const HOUR = 60;
const DAY = 24 * HOUR;

const GREENHOUSE = { retrievalMethod: 'Greenhouse Job Board API (JSON, no key)', documentationUrl: 'https://developers.greenhouse.io/job-board.html', permissionNote: 'Greenhouse documents this endpoint for reading an employer’s published jobs without authentication.' };
const LEVER = { retrievalMethod: 'Lever Postings API (JSON, no key)', documentationUrl: 'https://github.com/lever/postings-api', permissionNote: 'Lever documents that postings in the published state are publicly viewable through this API.' };
const ASHBY = { retrievalMethod: 'Ashby job posting API (JSON, no key)', documentationUrl: 'https://developers.ashbyhq.com/docs/public-job-posting-api', permissionNote: 'Ashby documents this endpoint for reading an employer’s currently published postings.' };

const employer = (adapter: 'greenhouse' | 'lever' | 'ashby', board: string, organization: string, homepage: string, options: { skipPhrase?: string } = {}): SourceDefinition => ({
  id: `${adapter}-${board.toLowerCase()}`, name: `${organization} careers`, homepage, sourceType: 'employer_feed', isOfficial: true, adapter, config: { board, organization, ...options },
  ...{ greenhouse: GREENHOUSE, lever: LEVER, ashby: ASHBY }[adapter], syncIntervalMinutes: 12 * HOUR, staleAfterHours: 72,
});

/**
 * The pilot set. A source belongs here only after its access rules were read and a real response was
 * retrieved. Candidates that were rejected, and why, are listed in docs/SOURCES.md.
 */
export const SOURCES: SourceDefinition[] = [
  {
    id: 'reviewed-programs', name: 'Reviewed program registry', homepage: 'https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR/blob/main/data/curated/programs.json',
    sourceType: 'reviewed_registry', isOfficial: true, retrievalMethod: 'Facts read by a reviewer from each organizer’s official page', adapter: 'registry', config: { file: 'programs.json' },
    permissionNote: 'Stores short factual summaries written for this project, with a link to the official page each fact came from.', documentationUrl: null, syncIntervalMinutes: DAY, staleAfterHours: 14 * 24,
  },
  {
    id: 'codeforces', name: 'Codeforces', homepage: 'https://codeforces.com/contests', sourceType: 'contest_platform', isOfficial: true, retrievalMethod: 'Codeforces API (JSON, no key)', adapter: 'codeforces', config: {},
    permissionNote: 'All API methods can be called anonymously, at most once every two seconds.', documentationUrl: 'https://codeforces.com/apiHelp', syncIntervalMinutes: 12 * HOUR, staleAfterHours: 72,
  },
  {
    id: 'confs-tech', name: 'confs.tech open data', homepage: 'https://confs.tech', sourceType: 'open_dataset', isOfficial: false, retrievalMethod: 'JSON files in a public GitHub repository', adapter: 'conferences',
    config: { topics: ['general', 'data', 'python', 'javascript', 'security', 'devops'], countries: ['IN'] },
    permissionNote: 'MIT-licensed community dataset. Every listing stays marked as needing verification.', documentationUrl: 'https://github.com/tech-conferences/conference-data', syncIntervalMinutes: 3 * DAY, staleAfterHours: 14 * 24,
  },
  {
    id: 'community', name: 'Student submissions', homepage: 'https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR', sourceType: 'community', isOfficial: false, retrievalMethod: 'Sent in through the form and checked by a moderator', adapter: 'manual', config: {},
    permissionNote: 'Nothing appears until a moderator approves it, and it stays labelled as community submitted until someone verifies it.', documentationUrl: null, syncIntervalMinutes: DAY, staleAfterHours: 14 * 24, manual: true,
  },
  { ...employer('greenhouse', 'enterpret', 'Enterpret', 'https://www.enterpret.com/careers'), retired: 'Turned off since 29 December 2026: the employer moved to a hiring system this app cannot read yet, and the old board no longer answers.' },
  employer('greenhouse', 'cloudsek', 'CloudSEK', 'https://www.cloudsek.com/careers'),
  employer('greenhouse', 'karya', 'Karya', 'https://job-boards.greenhouse.io/karya'),
  employer('greenhouse', 'razorpaysoftwareprivatelimited', 'Razorpay', 'https://razorpay.com/jobs/'),
  employer('greenhouse', 'stripe', 'Stripe', 'https://stripe.com/jobs'),
  employer('greenhouse', 'databricks', 'Databricks', 'https://www.databricks.com/company/careers'),
  employer('greenhouse', 'rubrik', 'Rubrik', 'https://www.rubrik.com/company/careers'),
  employer('greenhouse', 'cloudflare', 'Cloudflare', 'https://www.cloudflare.com/careers/'),
  employer('greenhouse', 'figma', 'Figma', 'https://www.figma.com/careers/'),
  employer('greenhouse', 'mongodb', 'MongoDB', 'https://www.mongodb.com/company/careers'),
  employer('greenhouse', 'singlestore', 'SingleStore', 'https://www.singlestore.com/careers/'),
  employer('greenhouse', 'point72', 'Point72', 'https://careers.point72.com/'),
  employer('lever', 'drivetrain', 'Drivetrain', 'https://jobs.lever.co/drivetrain'),
  employer('lever', 'mactores', 'Mactores', 'https://jobs.lever.co/mactores'),
  // Weekday also recruits for clients it does not name. A student cannot check who those employers are.
  employer('lever', 'weekdayworks', 'Weekday', 'https://jobs.lever.co/weekdayworks', { skipPhrase: 'role is for one of our clients' }),
  employer('lever', 'paytmpayments', 'Paytm Payments', 'https://jobs.lever.co/paytmpayments'),
  employer('lever', 'paytm', 'Paytm', 'https://jobs.lever.co/paytm'),
  employer('lever', 'Wayground', 'Wayground', 'https://jobs.lever.co/Wayground'),
  employer('lever', 'meesho', 'Meesho', 'https://jobs.lever.co/meesho'),
  employer('lever', 'cred', 'CRED', 'https://jobs.lever.co/cred'),
  employer('lever', 'hevodata', 'Hevo Data', 'https://jobs.lever.co/hevodata'),
  employer('lever', 'merklescience', 'Merkle Science', 'https://jobs.lever.co/merklescience'),
  employer('lever', 'palantir', 'Palantir', 'https://www.palantir.com/careers/'),
  employer('ashby', 'airbound', 'Airbound', 'https://jobs.ashbyhq.com/airbound'),
  employer('ashby', 'humanarchive', 'Human Archive', 'https://jobs.ashbyhq.com/humanarchive'),
  employer('ashby', 'interview-kickstart', 'Interview Kickstart', 'https://jobs.ashbyhq.com/interview-kickstart'),
  employer('ashby', 'hex', 'Hex', 'https://jobs.ashbyhq.com/hex'),
  employer('ashby', 'composio', 'Composio', 'https://jobs.ashbyhq.com/composio'),
  employer('ashby', 'sarvam', 'Sarvam AI', 'https://jobs.ashbyhq.com/sarvam'),
  employer('ashby', 'notion', 'Notion', 'https://www.notion.com/careers'),
];
