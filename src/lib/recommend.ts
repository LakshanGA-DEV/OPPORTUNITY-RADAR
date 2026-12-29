import { containsPlace, skillKey } from './aliases';
import { countryName, CATEGORY_DEFAULTS, SUBCATEGORIES, type CategorySlug, type Subcategory } from './taxonomy';
import { evaluateEligibility, type EligibilityCriteria, type EligibilityProfile, type EligibilityResult } from './eligibility';

export type RecommendationProfile = EligibilityProfile & {
  city: string | null;
  skills: string[];
  interests: string[];
  preferredCategories: string[];
  preferredLocations: string[];
  remotePreference: string;
};

export type RecommendableListing = EligibilityCriteria & {
  category: string;
  subcategory: string;
  skills: string[];
  countries: string[];
  city: string | null;
  locationText: string | null;
  participationMode: string;
  beginnerFriendly: boolean | null;
};

export type Recommendation = { score: number; reasons: string[]; explanation: string | null; eligibility: EligibilityResult };

/** Points per signal. They are visible here on purpose: the ranking has no hidden model. */
export const WEIGHTS = { interest: 30, category: 20, skill: 8, skillCap: 32, city: 10, country: 8, remote: 8, global: 6, incompletePenalty: 6 } as const;

const sentence = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

export function recommend(o: RecommendableListing, p: RecommendationProfile): Recommendation {
  const eligibility = evaluateEligibility(o, p);
  let score = 0;
  const reasons: string[] = [];

  if (p.interests.includes(o.subcategory)) {
    score += WEIGHTS.interest;
    const field = SUBCATEGORIES[o.subcategory as Subcategory] ?? o.subcategory;
    reasons.push(`matches your interest in ${field.startsWith('AI ') ? field : field.toLowerCase()}`);
  }
  if (p.preferredCategories.includes(o.category)) {
    score += WEIGHTS.category;
    const type = CATEGORY_DEFAULTS[o.category as CategorySlug]?.name.toLowerCase() ?? o.category;
    // "Matches your interest in hackathon" already says it.
    if (o.subcategory !== o.category || !p.interests.includes(o.subcategory)) reasons.push(`is ${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type}`);
  }
  const mine = new Set(p.skills.map(skillKey));
  const shared = o.skills.filter((s) => mine.has(skillKey(s)));
  if (shared.length) {
    score += Math.min(WEIGHTS.skillCap, shared.length * WEIGHTS.skill);
    reasons.push(`mentions ${sentence(shared.slice(0, 3))} from your skills`);
  }
  const places = [...p.preferredLocations, p.city ?? ''].map((x) => x.trim()).filter(Boolean);
  const here = `${o.city ?? ''} | ${o.locationText ?? ''}`;
  const place = places.find((x) => containsPlace(here, x));
  if (place) {
    score += WEIGHTS.city;
    reasons.push(`is in ${o.city ?? o.locationText}`);
  } else if (p.country && o.countries.includes(p.country)) {
    score += WEIGHTS.country;
    reasons.push(`is in ${countryName(p.country)}`);
  }
  if (o.participationMode === 'remote' && p.remotePreference !== 'prefer_onsite') {
    score += WEIGHTS.remote;
    reasons.push('is remote');
  }
  if (p.remotePreference === 'remote_only' && (o.participationMode === 'onsite' || o.participationMode === 'hybrid')) score -= 40;
  if (o.eligibilityScope === 'global' || (o.eligibilityScope === 'global_except' && p.country && !o.excludedCountries.includes(p.country))) {
    score += WEIGHTS.global;
    if (p.country) reasons.push(`accepts applicants from ${countryName(p.country)}`);
  } else if (p.country && o.eligibilityScope === 'countries' && o.eligibilityCountries.includes(p.country)) {
    score += WEIGHTS.global;
    reasons.push(`accepts applicants from ${countryName(p.country)}`);
  }
  if (eligibility.verdict === 'incomplete') score -= WEIGHTS.incompletePenalty;
  // Known criteria always win over a good match.
  if (eligibility.verdict === 'not_eligible') score = Math.min(score, 0) - 100;

  const explanation = eligibility.verdict !== 'not_eligible' && reasons.length ? `Recommended because it ${sentence(reasons.slice(0, 3))}.` : null;
  return { score, reasons, explanation, eligibility };
}

/** The profile details that eligibility and matching still lack, in plain words. */
export function profileGaps(p: Pick<RecommendationProfile, 'country' | 'educationLevel' | 'graduationYear' | 'programYears' | 'skills' | 'interests'>): string[] {
  return ([[!p.country, 'country'], [!p.educationLevel, 'education level'], [!p.graduationYear, 'graduation year'], [!p.programYears, 'course length'], [!p.skills.length, 'skills'], [!p.interests.length, 'fields of interest']] as const)
    .filter(([missing]) => missing).map(([, name]) => name);
}
