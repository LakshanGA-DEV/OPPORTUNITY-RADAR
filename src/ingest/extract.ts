import type { EducationLevel, Subcategory } from '@/lib/taxonomy';
import { COUNTRIES } from '@/lib/taxonomy';
import { clip, sentences } from './text';

/* ---------- Roles ---------- */

const INTERN = /\bintern(s|ship|ships)?\b/i;
const NOT_INTERN = /\bintern(ship)?s?\s+(program\s+)?(manager|recruiter|coordinator|lead|mentor)\b|\b(recruiter|coordinator|manager)\b.*\binternship\s+program/i;
export const isInternship = (title: string, employmentType?: string | null) =>
  !NOT_INTERN.test(title) && (INTERN.test(title) || /^intern(ship)?s?$/i.test(employmentType?.trim() ?? ''));

const SUBCATEGORY_RULES: [Subcategory, RegExp][] = [
  ['ai_ml', /\b(machine learning|deep learning|ai|ml|nlp|computer vision|llm|genai|artificial intelligence)\b/i],
  ['security', /\b(security|threat|penetration|offensive|soc analyst|infosec)\b/i],
  ['hardware', /\b(hardware|embedded|firmware|fpga|vlsi|asic|robotics|electrical|mechanical)\b/i],
  ['research', /\b(research|researcher|scientist)\b/i],
  // The role itself outranks the team it serves: recruiting for product teams is still recruiting.
  ['business', /\b(talent acquisition|recruit\w*|human resources|hr|marketing(?! data| analy\w+| scien\w+)|sales(?! engineer| data| analy\w+))\b/i],
  ['web_mobile', /\b(front[- ]?end|full[- ]?stack|web|android|ios|mobile)\b/i],
  ['software', /\b(software (engineer(ing)?|developer|development)|sde|back[- ]?end)\b/i],
  ['data', /\bdata\b/i],
  ['software', /\b(software|developer|devops|platform|infrastructure|engineer(ing)?)\b/i],
  ['design', /\b(design|designer|ux|ui)\b/i],
  ['product', /\bproduct\b/i],
  ['business', /\b(business|marketing|sales|finance|financial|strategy|operations|ops|hr|human resources|talent|recruit\w*|people|legal|account|partnerships?|content|communications?|consult\w*|analyst)\b/i],
];
export function subcategoryOf(title: string): Subcategory {
  return SUBCATEGORY_RULES.find(([, re]) => re.test(title))?.[0] ?? 'other';
}

/* ---------- Skills ---------- */

const SKILLS: [string, RegExp][] = [
  ['Python', /\bpython\b/i], ['Java', /\bjava\b(?!\s*script)/i], ['JavaScript', /\bjavascript\b|\bnode\.?js\b/i], ['TypeScript', /\btypescript\b/i],
  ['React', /\bReact(\.?js)?\b(?!\s+(quickly|fast|to|swiftly|promptly|calmly|appropriately|in|with|when)\b)/], ['C++', /\bc\+\+/i], ['C#', /\bc#/i],
  // "Go" is also a verb, so it counts only where it sits in a list of languages.
  ['Go', /\b[Gg]olang\b|(?<=[,/(]\s?)Go\b|(?<=\b(and|or) )Go\b(?=\s*([.,;)]|$))|\bGo\b(?=\s*([,/)]|programming\b|(and|or) [A-Z]))/], ['Rust', /\bRust\b/],
  ['Kotlin', /\bkotlin\b/i], ['Swift', /\bSwift\b(?!\s+(action|response|resolution|decision|and decisive)\b)/], ['SQL', /\bsql\b/i], ['PostgreSQL', /\bpostgres(ql)?\b/i], ['MongoDB', /\bmongodb\b/i],
  ['Machine learning', /\bmachine learning\b|\bML\b/], ['Deep learning', /\bdeep learning\b/i], ['LLMs', /\bLLMs?\b|\blarge language models?\b/i],
  ['NLP', /\bNLP\b|\bnatural language processing\b/i], ['Computer vision', /\bcomputer vision\b/i], ['PyTorch', /\bpytorch\b/i], ['TensorFlow', /\btensorflow\b/i],
  ['scikit-learn', /\bscikit-learn\b|\bsklearn\b/i], ['Pandas', /\bpandas\b/i], ['Statistics', /\bstatistic(s|al)\b/i], ['Data analysis', /\bdata analysis\b|\banaly[sz]ing data\b/i],
  ['Excel', /\b(MS|Microsoft|Advanced) Excel\b|\bExcel\b(?=\s*(,|\/|\)|sheets?|skills|or Google))/], ['Tableau', /\btableau\b/i], ['Power BI', /\bpower ?bi\b/i],
  ['AWS', /\baws\b|\bamazon web services\b/i], ['Google Cloud', /\bgcp\b|\bgoogle cloud\b/i], ['Azure', /\bazure\b/i], ['Docker', /\bdocker\b/i], ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
  ['Linux', /\blinux\b/i], ['Git', /\bgit\b|\bgithub\b/i], ['REST APIs', /\brest(ful)? apis?\b/i], ['Distributed systems', /\bdistributed systems?\b/i],
  ['Figma', /\bfigma\b/i], ['Networking', /\btcp\/ip\b|\bnetworking (protocols|concepts|fundamentals)\b/i], ['Penetration testing', /\bpenetration test(ing)?\b|\bpentest/i],
  ['Burp Suite', /\bburp ?suite\b/i], ['OWASP', /\bowasp\b/i], ['Algorithms', /\balgorithms\b/i],
  ['HTML', /\bhtml5?\b/i], ['CSS', /\bcss3?\b/i], ['Next.js', /\bnext\.?js\b/i], ['Flask', /\bFlask\b/], ['Django', /\bdjango\b/i], ['FastAPI', /\bfastapi\b/i], ['Spring Boot', /\bspring ?boot\b/i],
  ['GraphQL', /\bgraphql\b/i], ['Redis', /\bredis\b/i], ['Kafka', /\bkafka\b/i], ['Spark', /\b(Apache Spark|PySpark)\b|\bSpark\b(?=\s*([,/)]|SQL\b))/], ['Airflow', /\bairflow\b/i], ['Snowflake', /\bSnowflake\b/],
  ['NumPy', /\bnumpy\b/i], ['OpenCV', /\bopencv\b/i], ['Hugging Face', /\bhugging ?face\b/i], ['LangChain', /\blangchain\b/i], ['MATLAB', /\bmatlab\b/i], ['Verilog', /\b(system)?verilog\b/i],
  ['Terraform', /\bterraform\b/i], ['CI/CD', /\bci\s?\/\s?cd\b/i],
];
/** Skills the text mentions. The interface labels them "mentioned", not "required". */
export const skillsIn = (text: string | null) => (text ? SKILLS.filter(([, re]) => re.test(text)).map(([name]) => name) : []);

/* ---------- Places ---------- */

const IN_PLACES: Record<string, [string, string]> = {
  bengaluru: ['Bengaluru', 'Karnataka'], bangalore: ['Bengaluru', 'Karnataka'], mumbai: ['Mumbai', 'Maharashtra'], pune: ['Pune', 'Maharashtra'],
  'navi mumbai': ['Navi Mumbai', 'Maharashtra'], hyderabad: ['Hyderabad', 'Telangana'], chennai: ['Chennai', 'Tamil Nadu'], coimbatore: ['Coimbatore', 'Tamil Nadu'],
  madurai: ['Madurai', 'Tamil Nadu'], delhi: ['New Delhi', 'Delhi'], 'new delhi': ['New Delhi', 'Delhi'], noida: ['Noida', 'Uttar Pradesh'], 'greater noida': ['Greater Noida', 'Uttar Pradesh'],
  gurugram: ['Gurugram', 'Haryana'], gurgaon: ['Gurugram', 'Haryana'], kolkata: ['Kolkata', 'West Bengal'], ahmedabad: ['Ahmedabad', 'Gujarat'], jaipur: ['Jaipur', 'Rajasthan'],
  kochi: ['Kochi', 'Kerala'], thiruvananthapuram: ['Thiruvananthapuram', 'Kerala'], thrissur: ['Thrissur', 'Kerala'], indore: ['Indore', 'Madhya Pradesh'], lucknow: ['Lucknow', 'Uttar Pradesh'],
  chandigarh: ['Chandigarh', 'Chandigarh'], bhubaneswar: ['Bhubaneswar', 'Odisha'], patiala: ['Patiala', 'Punjab'], rajpura: ['Rajpura', 'Punjab'],
};
const CITY_COUNTRY: Record<string, string> = {
  london: 'GB', lisbon: 'PT', porto: 'PT', madrid: 'ES', barcelona: 'ES', warsaw: 'PL', 'san francisco': 'US', 'new york': 'US', 'new york city': 'US', seattle: 'US', 'mountain view': 'US', 'palo alto': 'US', bellevue: 'US', denver: 'US', austin: 'US',
  chicago: 'US', boston: 'US', honolulu: 'US', 'washington, d.c.': 'US', toronto: 'CA', vancouver: 'CA', dublin: 'IE', singapore: 'SG', bucharest: 'RO', berlin: 'DE', munich: 'DE',
  paris: 'FR', amsterdam: 'NL', aarhus: 'DK', belgrade: 'RS', tokyo: 'JP', seoul: 'KR', sydney: 'AU', stockholm: 'SE', zurich: 'CH', geneva: 'CH',
};
const US_STATES = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|IA|ID|IL|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY|D\.?C\.?|California|Washington|New York|Texas|Colorado|Massachusetts|Virginia|Hawaii|Illinois|Georgia|Florida)\b/;
const NAME_TO_CODE = new Map(Object.entries(COUNTRIES).map(([code, name]) => [name.toLowerCase(), code]));
for (const [alias, code] of [['u.s.a.', 'US'], ['usa', 'US'], ['us', 'US'], ['u.k.', 'GB'], ['uk', 'GB'], ['turkey', 'TR'], ['uae', 'AE'], ['korea', 'KR'], ['czech republic', 'CZ']] as const) NAME_TO_CODE.set(alias, code);

export const countryCode = (name: string | null | undefined) => (name ? (NAME_TO_CODE.get(name.trim().toLowerCase()) ?? null) : null);

export type Place = { locationText: string | null; city: string | null; region: string | null; countries: string[] };

/** Reads a location line as written. A country is recorded only when it is named or the city is unambiguous. */
export function parsePlace(raw: string | null | undefined): Place {
  const text = raw?.replace(/\s+/g, ' ').trim();
  if (!text) return { locationText: null, city: null, region: null, countries: [] };
  // "Remote - India", "US-Remote" and "Remote (India)" all name a place next to the way of working.
  const parts = text
    .replace(/\(([^)]*)\)/g, (whole, inside: string) => (countryCode(inside) || IN_PLACES[inside.trim().toLowerCase()] ? `, ${inside}` : whole))
    .replace(/\s+[-–—]\s+/g, ', ')
    .replace(/[-–](?=(remote|hybrid|onsite|on-site)\b)|(?<=\b(remote|hybrid|onsite|on-site))[-–]/gi, ', ');
  const countries = new Set<string>();
  let city: string | null = null;
  let region: string | null = null;
  for (const part of parts.split(/\s*[;|/]\s*|\s+or\s+/)) {
    const bits = part.split(',').map((b) => b.replace(/\(.*?\)|\b(remote|hybrid|onsite|on-site|office|hq)\b|[-–]\s*$/gi, '').trim()).filter(Boolean);
    let code: string | null = null;
    for (const bit of [...bits].reverse()) code ??= countryCode(bit);
    for (const bit of bits) {
      const known = IN_PLACES[bit.toLowerCase()];
      if (known && (!code || code === 'IN')) {
        code = 'IN';
        city ??= known[0];
        region ??= known[1];
      }
    }
    if (code === 'IN' && bits.length > 1 && !city) city = bits[0] ?? null;
    if (!code && bits.slice(1).some((b) => US_STATES.test(b))) code = 'US';
    if (!code) for (const bit of bits) code ??= CITY_COUNTRY[bit.toLowerCase()] ?? null;
    if (code) countries.add(code);
    if (!city && bits[0] && !countryCode(bits[0]) && (code || bits.length > 1)) {
      city = bits[0];
      // "Seattle, San Francisco, New York" is a list of cities, not "city, region, country".
      region ??= bits.length === 3 && !CITY_COUNTRY[bits[1]!.toLowerCase()] ? (bits[1] ?? null) : null;
    }
  }
  return { locationText: text, city, region, countries: [...countries] };
}

export function modeOf(text: string): 'remote' | 'hybrid' | 'onsite' | 'unspecified' {
  if (/\bhybrid\b/i.test(text)) return 'hybrid';
  if (/\bremote\b/i.test(text)) return 'remote';
  if (/\bon-?\s?site\b|\bin[- ](person|office)\b/i.test(text)) return 'onsite';
  return 'unspecified';
}

/* ---------- Requirements ---------- */

const ASKS_FOR_STUDY = /\b(pursu\w+|enrol\w+|graduat\w+|degree|student|undergraduate|final[- ]year|penultimate)\b/i;
const NOT_ABOUT_APPLICANT = /\b(our (customers|clients|mission|founders|team)|equal opportunity|regardless of|without regard|veteran|benefits include)\b/i;
const STUDYING_NOW = /\b(pursu\w+|enrol\w+|currently|working towards?)\b/i;
/** A year tied to graduating, as opposed to any other date in the same sentence. */
const GRADUATION_YEAR = /\bgraduat\w*[^.;]{0,60}?\b20[2-3]\d\b|\b20[2-3]\d\s+(pass[- ]?outs?|graduates?|batch)\b/i;
/** A sentence that asks the applicant for a level of study, rather than one that merely mentions it. */
const STATES_LEVEL = /\b(pursu\w+|enrol\w+|student|working towards?|final[- ]year|penultimate|currently|degree|will graduate|graduat(e|ing) (in|with|between|by|before|after|from))\b/i;
const RULES_OUT = /\b(cannot|can not|must not|not be (currently )?enrolled|not required|not have)\b/i;
/** A diploma alone is usually a minimum for any job, so only wording about current school leavers counts. */
const SCHOOL_LEAVER = /\b(graduating (from )?high school|high school (students?|seniors?)|high school certificate of graduation|(enrolled )?in high school)\b/i;
// Short forms such as BE, BS and MS count only in capitals with degree-like words around them: "be" is a verb.
const LEVELS: [EducationLevel, RegExp[]][] = [
  ['bachelors', [/\b(bachelor(['’]?s)?|b\.?\s?tech|b\.?sc|bca|undergraduate)\b/i, /\bB\.[ES]\.|\bB[ES]\b(?=\s*([/,)]|or\b|in\b|degree\b))/]],
  ['masters', [/\b(master['’]s|masters|master (of|degree)|m\.?\s?tech|m\.?sc|mba|mca|pgdm|graduate student|postgraduates?)\b/i, /\bM\.[SE]\.|\bMS\b(?=\s*([/,)]|or\b|in\b|degree\b))/]],
  ['phd', [/\b(ph\.?\s?d|doctora\w+)\b/i]],
];

export type Requirements = {
  educationLevels: EducationLevel[];
  gradYearMin: number | null;
  gradYearMax: number | null;
  eligibilityNotes: string | null;
  workAuthorization: string | null;
  experienceRequirements: string | null;
  duration: string | null;
  compensationSentence: string | null;
  unpaid: boolean;
};

const AMOUNT = /[$€£₹]\s?\d|\b(INR|USD|EUR|GBP|CHF|SGD|CAD)\s?\d/;
const AMOUNT_ALONE = /^[^\p{L}\p{N}]*((INR|USD|EUR|GBP|CHF|SGD|CAD|[$€£₹])\s?)?\d[\d,.]*[kK]?(\s?(—|–|-|to)\s?[$€£₹]?\s?\d[\d,.]*[kK]?)?\s?(INR|USD|EUR|GBP|CHF|SGD|CAD)?(\s?(per|an?|\/)\s?(hour|week|month|year))?$/u;
const PAY_WORDS = /\b(salary|pay|hourly|monthly|compensation|stipend)\b/i;
const PAY_PROMISED = /\b(competitive|industry[- ]leading|attractive|generous)\s+(\w+\s+){0,2}?(salary|stipend|compensation|pay)\b|\bpaid\s+([\w-]+\s+){0,3}?(internship|co-?op|position|program(me)?|role|fellowship)\b/i;

/** The sentence that says the role pays: an amount first, then an amount printed on its own line, then a plain statement. */
function paySentence(text: string | null, all: string[]): string | undefined {
  const short = all.filter((s) => s.length < 600);
  const stated = short.find((s) => /\b(stipend|unpaid)\b/i.test(s)) ?? short.find((s) => PAY_WORDS.test(s) && AMOUNT.test(s));
  if (stated) return stated;
  const lines = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const at = lines.findIndex((l) => AMOUNT.test(l) && AMOUNT_ALONE.test(l));
  if (at >= 0 && PAY_WORDS.test(text!)) {
    const heading = lines[at - 1];
    return heading && heading.length < 80 && /\b(rate|range|salary|pay|compensation|stipend)\b/i.test(heading) ? `${heading}: ${lines[at]}` : lines[at];
  }
  return short.find((s) => PAY_PROMISED.test(s));
}

export function requirementsIn(title: string, text: string | null): Requirements {
  const all = text ? sentences(text) : [];
  const study = all.filter((s) => ASKS_FOR_STUDY.test(s) && !NOT_ABOUT_APPLICANT.test(s) && s.length < 500);

  let levels: EducationLevel[] = [];
  if (/\bhigh school\b/i.test(title)) levels = ['high_school'];
  else if (/\bph\.?d\b/i.test(title)) levels = ['phd'];
  else if (/\bmaster'?’?s\b/i.test(title)) levels = ['masters'];
  else {
    const found = new Set<EducationLevel>();
    const asks = study.filter((s) => !RULES_OUT.test(s));
    const named = (s: string) => LEVELS.filter(([, patterns]) => patterns.some((re) => re.test(s))).map(([level]) => level);
    // What someone is studying now outranks a degree they are only expected to hold already.
    const current = asks.filter((s) => STUDYING_NOW.test(s) && named(s).length);
    for (const s of current.length ? current : asks.filter((t) => STATES_LEVEL.test(t))) for (const level of named(s)) found.add(level);
    levels = LEVELS.map(([l]) => l).filter((l) => found.has(l));
    if (!levels.length && asks.some((s) => SCHOOL_LEAVER.test(s))) levels = ['high_school'];
    // "(MBA)" in a title is the fallback: the text may also welcome PhD students.
    if (!levels.length && /\bMBA\b/.test(title)) levels = ['masters'];
  }

  let min: number | null = null;
  let max: number | null = null;
  // Postings also write "Graduation: Spring 2028", which sentence splitting would cut in two.
  const labelled = (text ?? '').split('\n').map((l) => l.replace(/^•\s*/, '')).find((l) => /^(expected )?graduation( date| year)?\s*:.*\b20[2-3]\d\b/i.test(l));
  // "2027/28" means 2027 or 2028.
  const gradSentence = (study.find((s) => GRADUATION_YEAR.test(s)) ?? labelled)?.replace(/\b(20)([2-3]\d)\s?\/\s?([2-3]\d)\b/g, '$1$2 or $1$3');
  if (gradSentence) {
    const years = [...gradSentence.matchAll(/\b(20[2-3]\d)\b/g)].map((m) => Number(m[1]));
    min = Math.min(...years);
    max = /\b(or later|onwards?|or after|and beyond|no earlier than)\b|\bafter\b(?=[^.]{0,20}\b20\d\d\b)/i.test(gradSentence) ? null : Math.max(...years);
    if (/\b(before|by|no later than)\b/i.test(gradSentence) && years.length === 1) min = null;
  }

  const work = all.find((s) => /\b(work authori[sz]ation|authori[sz]ed to work|right to work|legally (authori[sz]ed|eligible)|visa sponsorship|sponsor (a )?visas?|work (permit|visa)|(U\.?S\.?|EU|UK|Indian) citizen(s|ship)?|security clearance)\b/i.test(s));
  const experience = all.find((s) => (/\b(prior|previous|at least one)\b.{0,40}\b(internships?|experience)\b/i.test(s) || /\b\d\s*(\+|[-–]\s*\d)?\s*(years?|months?)\b.{0,20}\bexperience\b/i.test(s)) && s.length < 300);
  const pay = paySentence(text, all);
  const length = all.filter((s) => !/\b(onboarding|training|notice|probation|orientation)\b/i.test(s))
    .map((s) => (/\b(intern|duration|program|term)/i.test(s) ? /\b(\d{1,2}|two|three|four|six|twelve)([- ]?(to|–|-)[- ]?(\d{1,2}|six|twelve))?[- ](months?|weeks?)\b/i.exec(s)?.[0] : undefined)).find(Boolean);

  return {
    educationLevels: levels,
    gradYearMin: min,
    gradYearMax: max,
    eligibilityNotes: study.length ? clip(study.slice(0, 3).join('\n'), 700) : null,
    workAuthorization: work ? clip(work, 400) : null,
    experienceRequirements: experience ? clip(experience, 300) : null,
    duration: length ?? null,
    compensationSentence: pay ? clip(pay, 300) : null,
    unpaid: pay ? /\bunpaid\b/i.test(pay) : false,
  };
}
