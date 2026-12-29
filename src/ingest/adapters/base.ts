import { z } from 'zod';
import type { NormalizedOpportunity } from '../types';
import { SourceError } from '../types';

export function parseJson(body: string, url: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new SourceError(`Expected JSON from ${new URL(url).hostname}, received something else`, 'format');
  }
}

export function expectShape<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new SourceError(`${what} changed shape at "${issue?.path.join('.') || 'root'}": ${issue?.message}`, 'format');
  }
  return result.data;
}

/** A record with every optional fact unknown. Adapters fill in only what the source states. */
export function blank(): Omit<NormalizedOpportunity, 'externalId' | 'sourceUrl' | 'title' | 'organization' | 'category' | 'officialUrl' | 'verifiedAt' | 'verificationMethod'> {
  return {
    sourceUpdatedAt: null, subcategory: 'other', description: null, descriptionOrigin: 'source', applicationUrl: null,
    locationText: null, city: null, region: null, countries: [], participationMode: 'unspecified',
    eligibilityScope: 'unspecified', eligibilityCountries: [], excludedCountries: [], educationLevels: [], gradYearMin: null, gradYearMax: null,
    minYearsCompleted: null, yearsCompletedBy: null, minAge: null, eligibilityNotes: null, eligibilityComplete: false, workAuthorization: null,
    experienceRequirements: null, beginnerFriendly: null, skills: [],
    compensationType: 'not_disclosed', compensationDetails: null, compensationMin: null, compensationMax: null, compensationCurrency: null, compensationInterval: null,
    feeStatus: 'not_specified', feeDetails: null, benefits: [], prizeDetails: null, teamMin: null, teamMax: null, themes: [], requiredDocuments: [],
    applicationInstructions: null, duration: null, opensOn: null, opensAt: null, deadlineKind: 'not_confirmed', deadlineOn: null, deadlineAt: null,
    deadlineTimezone: null, deadlineNote: null, eventStart: null, eventEnd: null, eventStartAt: null, keyDates: [], openEvidence: null,
    verificationStatus: 'needs_verification', verificationNote: null,
  };
}

export const boardConfig = z.object({ board: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/), organization: z.string().min(1), /** Postings containing this phrase are left out. */ skipPhrase: z.string().min(5).optional() });
