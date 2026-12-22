import { countryName, EDUCATION_LEVELS, type EducationLevel } from './taxonomy';

export type EligibilityProfile = {
  country: string | null;
  educationLevel: string | null;
  graduationYear: number | null;
  programYears: number | null;
  isAdult: boolean | null;
};

export type EligibilityCriteria = {
  eligibilityScope: string;
  eligibilityCountries: string[];
  excludedCountries: string[];
  educationLevels: string[];
  gradYearMin: number | null;
  gradYearMax: number | null;
  minYearsCompleted: number | null;
  yearsCompletedBy: number | null;
  minAge: number | null;
  eligibilityComplete: boolean;
};

export type CheckState = 'met' | 'unmet' | 'unknown_profile' | 'not_published';
export type EligibilityCheck = { criterion: string; state: CheckState; detail: string };
export type Verdict = 'confirmed' | 'potential' | 'incomplete' | 'not_eligible';
export type EligibilityResult = { verdict: Verdict; checks: EligibilityCheck[] };

export const VERDICT_LABEL: Record<Verdict, string> = {
  confirmed: 'Eligibility confirmed',
  potential: 'Potentially eligible',
  incomplete: 'Eligibility information incomplete',
  not_eligible: 'Not eligible based on known criteria',
};

const levels = (codes: string[]) => codes.map((c) => EDUCATION_LEVELS[c as EducationLevel] ?? c).join(', ');

/**
 * Compares a profile with published criteria. It never fills gaps:
 *  - one failed criterion means not eligible;
 *  - confirmed needs every published criterion captured, checked and met;
 *  - anything the source or the profile leaves out lowers the verdict instead of being assumed.
 */
export function evaluateEligibility(o: EligibilityCriteria, p: EligibilityProfile): EligibilityResult {
  const checks: EligibilityCheck[] = [];
  const add = (criterion: string, state: CheckState, detail: string) => checks.push({ criterion, state, detail });

  const where = countryName(p.country);
  if (o.eligibilityScope === 'unspecified') {
    add('Country', 'not_published', 'The source does not say which countries can apply.');
  } else if (o.eligibilityScope === 'global') {
    add('Country', 'met', 'Open to applicants from any country.');
  } else if (!p.country) {
    add('Country', 'unknown_profile', 'Add your country to check this.');
  } else if (o.eligibilityScope === 'global_except') {
    if (o.excludedCountries.includes(p.country)) add('Country', 'unmet', `Applicants in ${where} are excluded.`);
    else add('Country', 'met', `Open worldwide with listed exclusions. ${where} is not one of them.`);
  } else if (o.eligibilityCountries.includes(p.country)) {
    add('Country', 'met', `Accepts applicants from ${where}.`);
  } else {
    add('Country', 'unmet', `Limited to ${o.eligibilityCountries.map((c) => countryName(c)).join(', ')}.`);
  }

  if (o.educationLevels.length === 0) {
    add('Education level', 'not_published', 'The source does not state an education level.');
  } else if (!p.educationLevel) {
    add('Education level', 'unknown_profile', `Asks for: ${levels(o.educationLevels)}. Add your education level to check this.`);
  } else {
    const ok = o.educationLevels.includes(p.educationLevel);
    add('Education level', ok ? 'met' : 'unmet', `Asks for: ${levels(o.educationLevels)}.`);
  }

  if (o.gradYearMin !== null || o.gradYearMax !== null) {
    const range = o.gradYearMin === o.gradYearMax ? `in ${o.gradYearMin}` : o.gradYearMin === null ? `by ${o.gradYearMax}` : o.gradYearMax === null ? `in ${o.gradYearMin} or later` : `between ${o.gradYearMin} and ${o.gradYearMax}`;
    if (!p.graduationYear) add('Graduation year', 'unknown_profile', `Asks for graduation ${range}. Add your graduation year to check this.`);
    else {
      const ok = (o.gradYearMin === null || p.graduationYear >= o.gradYearMin) && (o.gradYearMax === null || p.graduationYear <= o.gradYearMax);
      add('Graduation year', ok ? 'met' : 'unmet', `Asks for graduation ${range}. Yours is ${p.graduationYear}.`);
    }
  }

  if (o.minYearsCompleted !== null && o.yearsCompletedBy !== null) {
    const need = `${o.minYearsCompleted} completed year${o.minYearsCompleted === 1 ? '' : 's'} of study by mid-${o.yearsCompletedBy}`;
    if (!p.graduationYear || !p.programYears) {
      add('Years of study', 'unknown_profile', `Asks for ${need}. Add your graduation year and course length to check this.`);
    } else {
      const completed = p.programYears - (p.graduationYear - o.yearsCompletedBy);
      add('Years of study', completed >= o.minYearsCompleted ? 'met' : 'unmet', `Asks for ${need}. You will have completed ${Math.max(0, completed)}.`);
    }
  }

  if (o.minAge !== null) {
    if (o.minAge > 18) add('Age', 'unknown_profile', `Applicants must be at least ${o.minAge}. Check this yourself.`);
    else if (p.isAdult === null) add('Age', 'unknown_profile', `Applicants must be at least ${o.minAge}. Confirm this in your profile.`);
    else if (p.isAdult) add('Age', 'met', `Applicants must be at least ${o.minAge}.`);
    else if (o.minAge === 18) add('Age', 'unmet', 'Applicants must be at least 18.');
    else add('Age', 'unknown_profile', `Applicants must be at least ${o.minAge}. Check this yourself.`);
  }

  const has = (state: CheckState) => checks.some((c) => c.state === state);
  let verdict: Verdict;
  if (has('unmet')) verdict = 'not_eligible';
  else if (!has('met') || (has('not_published') && !checks.some((c) => c.state === 'met' && c.criterion !== 'Country'))) verdict = 'incomplete';
  else if (o.eligibilityComplete && !has('unknown_profile') && !has('not_published')) verdict = 'confirmed';
  else verdict = 'potential';
  return { verdict, checks };
}
