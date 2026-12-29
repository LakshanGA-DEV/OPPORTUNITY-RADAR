import { describe, expect, it } from 'vitest';
import { ADAPTERS } from '@/ingest/adapters';
import { isInternship, modeOf, parsePlace, requirementsIn, statedDeadline, subcategoryOf } from '@/ingest/extract';
import type { Transport } from '@/ingest/types';
import { closestWord } from '@/lib/spelling';
import { understand } from '@/lib/query';

/* Invented sentences that repeat wording patterns seen in real job postings. */

const read = (text: string, title = 'Research Intern') => requirementsIn(title, text);

describe('education level, more wordings', () => {
  it.each([
    ['Undergraduate, MS, or PhD candidates in physics or statistics.', ['bachelors', 'masters', 'phd']],
    ['MS, or PhD candidates in a quantitative discipline.', ['masters', 'phd']],
    ['Master’s or PhD candidate in computer science.', ['masters', 'phd']],
    ['PhD candidate in math/physics or another quantitative field.', ['phd']],
  ])('%s', (text, expected) => expect(read(text).educationLevels).toEqual(expected));
  it('reads both levels in a title', () => expect(read('A ten week program.', 'MS/PhD Data Scientist Intern').educationLevels).toEqual(['masters', 'phd']));
  it('does not read job candidates as a level', () => expect(read('We interview candidates in Pune. Our mentors hold PhD degrees from many places.').educationLevels).toEqual([]));
});

describe('graduation dates without the word graduation', () => {
  it.each(['Bachelor’s degree expected between Fall 2027 and Spring 2028.', 'Expected degree from December 2027 to August 2028.', 'Expected completion of your degree between June 2027 and May 2028.'])('%s', (text) => expect(read(text)).toMatchObject({ gradYearMin: 2027, gradYearMax: 2028 }));
  it('does not read a founding year', () => expect(read('We were founded in 2021 and expect to double in 2027. A degree is welcome.')).toMatchObject({ gradYearMin: null, gradYearMax: null }));
});

describe('duration', () => {
  it.each(['Interns get flexible paid time off and 20 weeks fully-paid parental leave.', 'It may take up to six weeks to hear back about your intern application.'])('ignores "%s"', (text) => expect(read(text).duration).toBeNull());
  it('reads a labelled duration inside glued text', () => expect(read('Remote, IndiaDuration: 6 months, with a full-time offer possible.').duration).toBe('6 months'));
  it('reads how long students must be available', () => expect(read('Final-year students available full-time for 6 months.').duration).toBe('6 months'));
});

describe('pay, more wordings', () => {
  it.each(['Compensation : 10k - 20k a month.', 'Stipend: ₹15,000 fixed.'])('counts "%s"', (text) => expect(read(text).compensationSentence).toBeTruthy());
  it.each(['Housing and a commuting stipend to help you settle in.', 'A daily travel stipend to ease your commute.', 'Relocation stipend available.'])('does not read the benefit "%s" as pay', (text) => expect(read(text).compensationSentence).toBeNull());
  it('still reads pay that also mentions housing', () => expect(read('The salary range for this role is $11,000 per month + housing stipend.').compensationSentence).toContain('$11,000'));
});

describe('field of work, more titles', () => {
  it.each([
    ['Tax Intern, New York City', 'business'], ['Trader Intern (12-week program)', 'business'], ['Corporate Access Intern', 'business'], ['Founder’s Office Intern', 'business'], ['SDR Intern', 'business'],
    ['Interview Coordination Specialist Intern', 'business'], ['MS/PhD Data Scientist, Proprietary Research', 'data'], ['Research Scientist Intern', 'research'], ['Data Research & AI Intern', 'ai_ml'],
  ])('%s is %s', (title, field) => expect(subcategoryOf(title)).toBe(field));
});

describe('lists of cities', () => {
  it.each([
    ['London, Paris, Hong Kong', ['FR', 'GB', 'HK']], ['Singapore, Hong Kong', ['HK', 'SG']], ['Hong Kong, Singapore, Japan', ['HK', 'JP', 'SG']], ['Hong Kong Japan', ['HK', 'JP']],
    ['London, England, United Kingdom', ['GB']], ['Paris, Texas, United States', ['US']], ['Vancouver, United States', ['US']], ['Hybrid in Bangalore, India', ['IN']], ['Seattle, San Francisco, New York', ['US']],
  ])('%s', (text, countries) => expect([...parsePlace(text).countries].sort()).toEqual(countries));
  it('does not keep the word "in" as part of the city', () => expect(parsePlace('Hybrid in Bangalore, India').city).toBe('Bengaluru'));
});

describe('way of working', () => {
  it.each([['Remote Sensing Intern', 'unspecified'], ['Hybrid Cloud Engineering Intern', 'unspecified'], ['Hybrid Vehicle Intern', 'unspecified'], ['Remote Python Intern', 'remote']])('%s is %s', (title, mode) => expect(modeOf(title)).toBe(mode));
});

describe('deadlines written in the posting', () => {
  it.each([
    ['Application deadline: 15 January 2027', '2027-01-15'], ['Apply by January 15, 2027 to be considered.', '2027-01-15'], ['Applications close on 5th February 2027.', '2027-02-05'], ['The last date to apply is 2027-03-01.', '2027-03-01'],
  ])('%s', (text, date) => expect(statedDeadline(text)).toMatchObject({ kind: 'date_only', date, note: text }));
  it.each(['Application deadline\n\nWe accept applications on an ongoing basis.', 'We hire interns on a rolling basis until all roles are filled.', 'There is no set application deadline for this position.'])('reads "%s" as rolling', (text) => expect(statedDeadline(text)).toMatchObject({ kind: 'rolling' }));
  it.each(['Offer deadline: 15 January 2027.', 'You work well to a deadline.', 'Apply by 15 January.', 'Apply by 03/04/2027.', 'The program runs until 15 January 2027.', 'Early applications close 1 January 2027 and final applications close 1 March 2027.', 'Apply by 31 February 2027.'])('leaves "%s" unconfirmed', (text) => expect(statedDeadline(text)).toBeNull());
});

describe('feeds with a broken HTML version', () => {
  it('uses the plain text when the HTML has lost its line breaks', async () => {
    const body = { jobs: [{ id: 'a', title: 'Intern', jobUrl: 'https://jobs.ashbyhq.com/x/a', isListed: true, descriptionHtml: 'About <b>you</b>You are pursuing a degree.What we offerFood', descriptionPlain: 'About you\n\nYou are pursuing a degree.\n\nWhat we offer\n\nFood' }] };
    const transport: Transport = { kind: 'snapshot', requests: 0, get: async (url) => ({ url, body: JSON.stringify(body), retrievedAt: new Date() }) };
    const { items } = await ADAPTERS.ashby!.run({ name: 'X', config: { board: 'x', organization: 'X' } } as never, transport, new Date());
    expect(items[0]!.description).toBe('About you\n\nYou are pursuing a degree.\n\nWhat we offer\n\nFood');
  });
  it('can skip postings made for unnamed clients', async () => {
    const post = (id: string, description: string) => ({ id, text: 'Sales Intern', hostedUrl: `https://jobs.lever.co/x/${id}`, description });
    const transport: Transport = { kind: 'snapshot', requests: 0, get: async (url) => ({ url, body: JSON.stringify([post('a', '<p>This role is for one of our clients</p>'), post('b', '<p>An internal role</p>')]), retrievedAt: new Date() }) };
    const { items, received } = await ADAPTERS.lever!.run({ name: 'X', config: { board: 'x', organization: 'X', skipPhrase: 'role is for one of' } } as never, transport, new Date());
    expect([received, items.map((i) => i.externalId)]).toEqual([2, ['b']]);
  });
});

describe('understanding a search', () => {
  it.each([
    ['remote python internship', { text: 'python internship', mode: 'remote', paid: false, skills: [] }], ['paid internship', { text: 'internship', mode: null, paid: true, skills: [] }], ['c++ intern', { text: 'intern', mode: null, paid: false, skills: ['C++'] }],
    ['C#', { text: '', mode: null, paid: false, skills: ['C#'] }], ['gsoc', { text: 'google summer of code', mode: null, paid: false, skills: [] }], ['swe intern', { text: 'software engineer intern', mode: null, paid: false, skills: [] }],
    ['"remote" sensing', { text: '"remote" sensing', mode: null, paid: false, skills: [] }], ['remote sensing', { text: 'remote sensing', mode: null, paid: false, skills: [] }],
  ])('%s', (q, expected) => expect(understand(q)).toMatchObject(expected));
});

describe('spelling suggestions', () => {
  const known = ['python', 'machine', 'learning', 'databricks', 'intern', 'interns', 'java', 'javascript', 'stripe'];
  it.each([['pyhton', 'python'], ['lerning', 'learning'], ['databrics', 'databricks'], ['mashine', 'machine'], ['javascrpt', 'javascript']])('%s becomes %s', (typo, word) => expect(closestWord(typo, known)).toBe(word));
  it.each(['python', 'zzzzzz', 'ml', 'lava'])('leaves %s alone', (word) => expect(closestWord(word, known)).toBeNull());
});

describe('wording found in a third group of employers', () => {
  it.each([['One position for MSc students in signal processing.', ['masters']], ['Suited to motivated Master’s students in physics.', ['masters']], ['Open to undergraduate students.', ['bachelors']]])('reads the plural in "%s"', (text, expected) => expect(read(text).educationLevels).toEqual(expected));
  it('separates the degree being studied from one already held in the same sentence', () => expect(read('Currently pursuing an MBA; Bachelor’s degree in engineering required.').educationLevels).toEqual(['masters']));
  it('keeps both when the second is an alternative', () => expect(read('Currently pursuing a Master’s; or a PhD in statistics.').educationLevels).toEqual(['masters', 'phd']));
  it.each(['$2,400 per week for our 11-week internship.', '₹25,000 a month.', '$54/hour'])('counts "%s" as pay', (text) => expect(read(text).compensationSentence).toBeTruthy());
  it.each(['Customers pay $20 per month for our product.', 'We process $5 a week per user.'])('does not count the price in "%s"', (text) => expect(read(text).compensationSentence).toBeNull());
  it.each([['Advanced R&D - Internship - Analog Design', 'hardware'], ['Digital Design Intern (ASIC)', 'hardware'], ['Signal Processing Intern', 'hardware'], ['Advanced R&D Intern', 'research'], ['Process Improvement Intern', 'business'], ['Digital Marketing Design Intern', 'business'], ['Communication System Modelling, R&D Intern', 'research']])('%s is %s', (title, field) => expect(subcategoryOf(title)).toBe(field));
  it('accepts "Internship/Co-op" as the feed’s own type', () => expect([isInternship('Process Improvement [Summer 2027]', 'Internship/Co-op'), isInternship('Firmware Engineer', 'Full time (Intern)'), isInternship('Firmware Engineer', 'Full-time')]).toEqual([true, true, false]));
});

describe('the pay sentence a student sees', () => {
  const pay = (text: string) => read(text).compensationSentence;
  it.each([
    ['Additional benefits may include a stipend to assist with relocation.\nThe monthly salary range is $6,500 to $8,500.', 'The monthly salary range is $6,500 to $8,500.'],
    ['CompensationThe monthly salary range is $6,500 to $8,500.', 'The monthly salary range is $6,500 to $8,500.'],
    ['Our base salary range in India is:\n₹50,000—₹60,000 INR', 'Our base salary range in India is: ₹50,000—₹60,000 INR'],
    ['- $2,400 per week for our internship', '$2,400 per week for our internship'],
    ['Stipend:\n₹20,000 per month', 'Stipend: ₹20,000 per month'],
    ['This is an unpaid internship. Our product has a salary report from $5.', 'This is an unpaid internship.'],
  ])('%s', (text, shown) => expect(pay(text)).toBe(shown));
  it('does not take a lunch stipend as pay', () => expect(pay('Perks include a lunch stipend and swag.')).toBeNull());
  it('does not take help with relocation as pay', () => expect(pay('Benefits include a stipend to assist with relocation.')).toBeNull());
  it('does not read unpaid leave as an unpaid role', () => expect(read('Staff may take unpaid leave.').unpaid).toBe(false));
});
