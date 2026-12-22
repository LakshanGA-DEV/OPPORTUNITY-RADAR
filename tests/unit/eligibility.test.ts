import { describe, expect, it } from 'vitest';
import { evaluateEligibility, type EligibilityCriteria, type EligibilityProfile } from '@/lib/eligibility';
import { recommend, type RecommendationProfile } from '@/lib/recommend';

const nothing: EligibilityCriteria = { eligibilityScope: 'unspecified', eligibilityCountries: [], excludedCountries: [], educationLevels: [], gradYearMin: null, gradYearMax: null, minYearsCompleted: null, yearsCompletedBy: null, minAge: null, eligibilityComplete: false };
const student: EligibilityProfile = { country: 'IN', educationLevel: 'bachelors', graduationYear: 2029, programYears: 4, isAdult: true };
const verdict = (o: Partial<EligibilityCriteria>, p: Partial<EligibilityProfile> = {}) => evaluateEligibility({ ...nothing, ...o }, { ...student, ...p }).verdict;

describe('eligibility', () => {
  it('stays incomplete when nothing is published', () => expect(verdict({})).toBe('incomplete'));
  it('does not treat "any country" alone as eligible', () => expect(verdict({ eligibilityScope: 'global' })).toBe('incomplete'));
  it('confirms only when every criterion is captured, answered and met', () => {
    const full = { eligibilityScope: 'countries', eligibilityCountries: ['IN'], educationLevels: ['bachelors'], eligibilityComplete: true };
    expect(verdict(full)).toBe('confirmed');
    expect(verdict({ ...full, eligibilityComplete: false })).toBe('potential');
    expect(verdict(full, { educationLevel: null })).toBe('potential');
    expect(verdict({ ...full, educationLevels: [] })).not.toBe('confirmed');
  });
  it.each<[string, Partial<EligibilityCriteria>, Partial<EligibilityProfile>]>([
    ['country', { eligibilityScope: 'countries', eligibilityCountries: ['US'] }, {}], ['exclusion', { eligibilityScope: 'global_except', excludedCountries: ['IN'] }, {}], ['degree level', { educationLevels: ['phd'] }, {}],
    ['graduation year', { gradYearMin: 2027, gradYearMax: 2028 }, {}], ['years of study', { minYearsCompleted: 3, yearsCompletedBy: 2027 }, {}], ['age', { minAge: 18 }, { isAdult: false }],
  ])('rejects on %s even when everything else fits', (_n, criteria, profile) => expect(verdict({ eligibilityScope: 'global', educationLevels: ['bachelors'], ...criteria }, profile)).toBe('not_eligible'));
  it('works out completed years of study', () => {
    expect(verdict({ educationLevels: ['bachelors'], minYearsCompleted: 2, yearsCompletedBy: 2027 })).toBe('potential');
    expect(verdict({ educationLevels: ['bachelors'], minYearsCompleted: 3, yearsCompletedBy: 2027 }, { graduationYear: 2028 })).toBe('potential');
  });
  it('asks for missing details instead of guessing', () => expect(evaluateEligibility({ ...nothing, gradYearMin: 2028 }, { ...student, graduationYear: null }).checks.find((c) => c.criterion === 'Graduation year')?.state).toBe('unknown_profile'));
});

describe('recommendations', () => {
  const profile: RecommendationProfile = { ...student, city: null, skills: ['python', 'Machine learning'], interests: ['ai_ml'], preferredCategories: ['internship'], preferredLocations: ['Bengaluru'], remotePreference: 'any' };
  const listing = { ...nothing, category: 'internship', subcategory: 'ai_ml', skills: ['Python', 'Machine learning'], countries: ['IN'], city: 'Bengaluru', locationText: 'Bengaluru', participationMode: 'onsite', beginnerFriendly: null };
  it('explains itself with facts from the listing', () => {
    const r = recommend(listing, profile);
    expect(r.score).toBeGreaterThan(50);
    expect(r.explanation).toBe('Recommended because it matches your interest in AI and machine learning, is an internship and mentions Python and Machine learning from your skills.');
  });
  it('never lets a strong match outrank a failed requirement', () => {
    const blocked = recommend({ ...listing, educationLevels: ['phd'] }, profile);
    expect(blocked.score).toBeLessThan(recommend({ ...listing, subcategory: 'other', skills: [], city: null, locationText: null, countries: [], category: 'event' }, profile).score);
    expect(blocked.explanation).toBeNull();
  });
  it('does not claim eligibility because of a high score', () => expect(recommend(listing, profile).eligibility.verdict).toBe('incomplete'));
  it('respects remote-only', () => expect(recommend(listing, { ...profile, remotePreference: 'remote_only' }).score).toBeLessThan(recommend(listing, profile).score));
});
