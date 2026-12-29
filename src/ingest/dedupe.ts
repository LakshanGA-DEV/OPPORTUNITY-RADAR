import { canonicalizeUrl } from '@/lib/url';

export type Comparable = {
  title: string; organization: string; category: string; officialUrl: string; applicationUrl: string | null; countries: string[]; city: string | null;
  deadlineOn: string | null; eventStart: string | null; description: string | null;
};

const LEGAL = /\b(pvt|private|ltd|limited|inc|llc|llp|gmbh|corp|corporation|technologies|technology|labs?|software|the|careers)\b/g;
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}+#. ]/gu, ' ').replace(/(?<!\d)\.(?!\d)/g, ' ').split(/\s+/).filter(Boolean);
export const organizationKey = (s: string) => words(s).join(' ').replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();

const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return shared / (a.size + b.size - shared);
};
const shingles = (s: string | null) => {
  const w = words(s ?? '').slice(0, 400);
  return new Set(w.slice(2).map((_, i) => `${w[i]} ${w[i + 1]} ${w[i + 2]}`));
};
/** Numbers, years and editions separate otherwise identical titles: "Round 1143" is not "Round 1144". */
const numbers = (s: string) => (s.match(/\d+(\.\d+)?/g) ?? []).sort().join(',');

export type Match = { score: number; reasons: string[]; certain: boolean };

/**
 * Scores how likely two listings are the same opportunity. `certain` allows an automatic merge and
 * needs either the same canonical page or agreement on every identifying fact. A similar title alone
 * never qualifies.
 */
export function compareListings(a: Comparable, b: Comparable): Match {
  const reasons: string[] = [];
  const urls = (o: Comparable) => new Set([o.officialUrl, o.applicationUrl].filter((u): u is string => !!u).map(canonicalizeUrl));
  const orgA = organizationKey(a.organization);
  const orgB = organizationKey(b.organization);
  // One name may contain the other only as whole words: "meta" is not "metabase".
  const within = (x: string, y: string) => y.length > 3 && ` ${x} `.includes(` ${y} `);
  const sameOrg = orgA === orgB || within(orgA, orgB) || within(orgB, orgA);
  const title = jaccard(new Set(words(a.title)), new Set(words(b.title)));
  const conflictingNumbers = numbers(a.title) !== numbers(b.title);
  const samePage = [...urls(a)].some((u) => urls(b).has(u));

  const differ = (x: string | null, y: string | null) => x !== null && y !== null && x !== y;
  const placesA = new Set([...a.countries, a.city ?? ''].filter(Boolean));
  const placesB = new Set([...b.countries, b.city ?? ''].filter(Boolean));
  const placeConflict = (a.city && b.city && a.city !== b.city) || (placesA.size > 0 && placesB.size > 0 && ![...placesA].some((p) => placesB.has(p)));
  const dateConflict = differ(a.deadlineOn, b.deadlineOn) || differ(a.eventStart, b.eventStart);

  if (samePage) reasons.push('Same official or application page');
  if (sameOrg) reasons.push('Same organization');
  if (title >= 0.6) reasons.push(title === 1 ? 'Same title' : 'Similar title');
  const datesAgree = (a.deadlineOn && a.deadlineOn === b.deadlineOn) || (a.eventStart && a.eventStart === b.eventStart);
  if (datesAgree) reasons.push('Same dates');
  const text = jaccard(shingles(a.description), shingles(b.description));
  if (text >= 0.6) reasons.push('Similar description');

  let score = (sameOrg ? 0.35 : 0) + title * 0.35 + (datesAgree ? 0.15 : 0) + Math.min(text, 1) * 0.15;
  if (samePage) score = Math.max(score, title >= 0.3 ? 0.98 : 0.75);
  if (placeConflict) score -= 0.3;
  if (dateConflict) score -= 0.25;
  if (conflictingNumbers) score -= 0.35;
  score = Math.max(0, Math.min(1, score));

  const agreed = sameOrg && title === 1 && !!datesAgree && !placeConflict && !dateConflict;
  return { score, reasons, certain: !conflictingNumbers && !placeConflict && ((samePage && title >= 0.3 && !dateConflict) || agreed) };
}
