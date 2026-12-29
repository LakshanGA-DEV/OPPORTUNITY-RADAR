import { describe, expect, it } from 'vitest';
import { ADAPTERS } from '@/ingest/adapters';
import { compareListings, type Comparable } from '@/ingest/dedupe';
import { parsePlace, requirementsIn, skillsIn, subcategoryOf } from '@/ingest/extract';
import { SourceError, type Transport } from '@/ingest/types';
import { recommend, type RecommendableListing, type RecommendationProfile } from '@/lib/recommend';
import { FIXTURE_SOURCES } from '../fixtures/feeds';

/* Invented sentences that repeat wording patterns seen in real job postings. */

const levels = (text: string, title = 'Research Intern') => requirementsIn(title, text).educationLevels;

describe('locations written with dashes or brackets', () => {
  it.each([
    ['Remote - India', null, ['IN']], ['India - Remote', null, ['IN']], ['Remote (India)', null, ['IN']], ['Bangalore - India', 'Bengaluru', ['IN']],
    ['Hybrid - Bengaluru', 'Bengaluru', ['IN']], ['US-Remote', null, ['US']], ['Remote, US', null, ['US']], ['Hybrid – Pune, India', 'Pune', ['IN']],
  ])('%s', (text, city, countries) => expect(parsePlace(text)).toMatchObject({ city, countries }));
  it('leaves hyphenated names alone', () => expect(parsePlace('Baden-Baden, Germany')).toMatchObject({ city: 'Baden-Baden', countries: ['DE'] }));
});

describe('education level', () => {
  it('does not read the word "be" as a B.E. degree', () => expect(levels('You must be currently enrolled in a PhD program.')).toEqual(['phd']));
  it('does not read "be" or "mastering" as degrees', () => expect(levels('You should be a student who enjoys mastering new tools.')).toEqual([]));
  it('still reads written degree abbreviations', () => expect(levels('Currently pursuing a B.E. / B.Tech or M.S. in Computer Science.')).toEqual(['bachelors', 'masters']));
  it('reads "pursuit of" a degree', () => expect(levels('Knowledge gained through pursuit of a Bachelor’s or Master’s degree in math.')).toEqual(['bachelors', 'masters']));
  it('reads "you will graduate with" a degree', () => expect(levels('You will graduate in spring 2028 with a Master’s or PhD degree in statistics.')).toEqual(['masters', 'phd']));
  it('reads a requirement that only names the degree', () => expect(levels('Bachelors degree in Technology (B.Tech) or any other graduation.')).toEqual(['bachelors']));
  it('ignores degrees an applicant must not hold', () => expect(levels('High school certificate of graduation at the start of the internship.\nCandidates cannot be enrolled in a university.\nCandidates cannot have previously earned an undergraduate degree.')).toEqual(['high_school']));
  it('does not treat a high school mention as the level when a degree is asked for', () => expect(levels('Currently pursuing a Bachelor’s degree.\nA high school diploma is required.')).toEqual(['bachelors']));
});

describe('graduation year', () => {
  it('reads "after" as open ended', () => expect(requirementsIn('Intern', 'You are pursuing a law degree with an expected graduation date after Summer 2027.')).toMatchObject({ gradYearMin: 2027, gradYearMax: null }));
});

describe('pay', () => {
  const pay = (text: string) => requirementsIn('Intern', text);
  it('finds an amount printed on its own line under a rate heading', () => expect(pay('The pay range for this role is listed below.\nHourly Rate\n$54—$60 USD').compensationSentence).toContain('$54'));
  it.each(['You will be rewarded a competitive salary and perks.', 'We offer industry-leading compensation, along with equity.', 'This is a 12 week paid summer internship program.'])('counts "%s" as paid', (s) => expect(pay(s).compensationSentence).toBeTruthy());
  it.each(['The company raised $7M in Series A funding.', 'Screen candidates and understand their salary expectations.', 'We offer paid time off to full-time staff.', 'Deals range from $5 to $50.'])('does not count "%s"', (s) => expect(pay(s).compensationSentence).toBeNull());
});

describe('field of work', () => {
  it.each([
    ['Talent Acquisition Intern- Product hiring', 'business'], ['Product Marketing -Intern', 'business'], ['Software Engineer, Internship - Data Connectors', 'software'],
    ['Data Engineer Intern', 'data'], ['Machine Learning Software Engineer Intern', 'ai_ml'], ['Software Engineering Intern, iOS', 'web_mobile'], ['Product Management Intern', 'product'], ['Product Design Intern', 'design'],
  ])('%s is %s', (title, field) => expect(subcategoryOf(title)).toBe(field));
});

describe('skills', () => {
  it('does not read ordinary verbs as languages', () => expect(skillsIn('Go and see our office. React quickly to incidents. Swift action matters.')).toEqual([]));
  it('still finds the languages when listed', () => expect(skillsIn('Java, Go, React and Swift.')).toEqual(expect.arrayContaining(['Java', 'Go', 'React', 'Swift'])));
  it('finds common web and data tools', () => expect(skillsIn('HTML, CSS, Next.js, FastAPI, Django, GraphQL, Redis, Kafka, Spark, Airflow, NumPy, OpenCV, LangChain, Terraform and CI/CD.')).toEqual(expect.arrayContaining(['HTML', 'CSS', 'Next.js', 'FastAPI', 'Django', 'GraphQL', 'Redis', 'Kafka', 'Spark', 'Airflow', 'NumPy', 'OpenCV', 'LangChain', 'Terraform', 'CI/CD'])));
});

describe('matching a profile', () => {
  const listing: RecommendableListing = {
    eligibilityScope: 'unspecified', eligibilityCountries: [], excludedCountries: [], educationLevels: [], gradYearMin: null, gradYearMax: null, minYearsCompleted: null, yearsCompletedBy: null, minAge: null, eligibilityComplete: false,
    category: 'internship', subcategory: 'software', skills: ['Machine learning', 'JavaScript', 'PostgreSQL'], countries: ['IN'], city: 'Bengaluru', locationText: 'Bengaluru', participationMode: 'onsite', beginnerFriendly: null,
  };
  const profile: RecommendationProfile = { country: null, educationLevel: null, graduationYear: null, programYears: null, isAdult: null, city: null, skills: [], interests: [], preferredCategories: [], preferredLocations: [], remotePreference: 'any' };
  it('knows common short names for skills', () => expect(recommend(listing, { ...profile, skills: ['ML', 'js', 'Postgres'] }).reasons.join()).toContain('Machine learning, JavaScript and PostgreSQL'));
  it('knows both spellings of a city', () => expect(recommend(listing, { ...profile, preferredLocations: ['Bangalore'] }).reasons).toContain('is in Bengaluru'));
  it('does not match a place inside another word', () => expect(recommend({ ...listing, city: 'Sydney', locationText: 'Sydney, Australia', countries: ['AU'] }, { ...profile, preferredLocations: ['US'] }).reasons).toEqual([]));
});

describe('duplicate detection', () => {
  const base: Comparable = { title: 'Software Engineering Intern', organization: 'Meta', category: 'internship', officialUrl: 'https://a.example/1', applicationUrl: null, countries: [], city: null, deadlineOn: '2027-01-30', eventStart: null, description: null };
  it('does not treat "Meta" and "Metabase" as one company', () => expect(compareListings(base, { ...base, organization: 'Metabase', officialUrl: 'https://b.example/2' }).certain).toBe(false));
  it('still matches a company written with its legal name', () => expect(compareListings({ ...base, organization: 'Razorpay' }, { ...base, organization: 'Razorpay Software Private Limited', officialUrl: 'https://b.example/2' }).certain).toBe(true));
});

describe('conference years', () => {
  const source = FIXTURE_SOURCES.find((s) => s.adapter === 'conferences')!;
  const run = async (now: Date, files: Record<string, unknown[]>) => {
    const asked: string[] = [];
    const transport: Transport = {
      kind: 'snapshot', requests: 0,
      async get(url) {
        asked.push(url);
        const year = /conferences\/(\d{4})\//.exec(url)![1]!;
        if (!files[year]) throw new SourceError('HTTP 404', 'http');
        return { url, body: JSON.stringify(files[year]), retrievedAt: now };
      },
    };
    const result = await ADAPTERS.conferences!.run({ ...source, config: { topics: ['general'], countries: ['IN'] } } as never, transport, now);
    return { asked, titles: result.items.map((i) => i.title) };
  };
  const conf = (name: string, startDate: string) => ({ name, url: `https://${name.toLowerCase().replace(/ /g, '-')}.example/`, startDate, city: 'Pune', country: 'India' });
  it('keeps this year’s remaining events while reading next year’s', async () => {
    const { titles } = await run(new Date('2026-11-05T00:00:00Z'), { 2026: [conf('December Conf', '2026-12-10')], 2027: [conf('March Conf', '2027-03-10')] });
    expect(titles.sort()).toEqual(['December Conf', 'March Conf']);
  });
  it('carries on when next year’s list is not published yet', async () => expect((await run(new Date('2026-10-05T00:00:00Z'), { 2026: [conf('December Conf', '2026-12-10')] })).titles).toEqual(['December Conf']));
  it('still reports a missing list for the current year', async () => await expect(run(new Date('2026-05-05T00:00:00Z'), {})).rejects.toThrow('HTTP 404'));
});

describe('wording found in postings from employers the rules were not written against', () => {
  const read = (text: string, title = 'Product Intern') => requirementsIn(title, text);
  it('reads "Graduation:" followed by its value', () => expect(read('Graduation: Spring 2027 - 2028')).toMatchObject({ gradYearMin: 2027, gradYearMax: 2028 }));
  it('reads a shortened second year', () => expect(read('Currently enrolled in an MBA program graduating in 2027/28.')).toMatchObject({ gradYearMin: 2027, gradYearMax: 2028 }));
  it('does not take a start date for a graduation year', () => expect(read('Who should apply: MBA students or recent graduates of a business school with an engineering degree, or engineers who are joining an MBA program in fall 2027.')).toMatchObject({ gradYearMin: null, gradYearMax: null }));
  it('reads "2027 graduates"', () => expect(read('Only 2027 graduates of engineering branches.')).toMatchObject({ gradYearMin: 2027, gradYearMax: 2027 }));
  it('takes the level being studied over one already held', () => expect(read('Currently enrolled in an MBA program.\nBachelor’s degree in engineering.').educationLevels).toEqual(['masters']));
  it('reads MBA in the title', () => expect(read('A top program is preferred.', 'Product Growth Intern (MBA)').educationLevels).toEqual(['masters']));
  it('does not report onboarding as the length of the internship', () => expect(read('Complete a 2-week onboarding program.\nAvailable full-time for the 12-week program.').duration).toBe('12-week'));
  it('takes the city from the title when the location only says how to work', async () => {
    const body = { jobs: [{ id: 1, title: 'Software Engineer Intern (2027) - Austin, TX', absolute_url: 'https://job-boards.greenhouse.io/x/jobs/1', location: { name: 'In-Office' }, content: '' }] };
    const transport: Transport = { kind: 'snapshot', requests: 0, get: async (url) => ({ url, body: JSON.stringify(body), retrievedAt: new Date() }) };
    const { items } = await ADAPTERS.greenhouse!.run({ name: 'X', config: { board: 'x', organization: 'X' } } as never, transport, new Date());
    expect(items[0]).toMatchObject({ locationText: 'Austin, TX', city: 'Austin', countries: ['US'], participationMode: 'onsite' });
  });
});
