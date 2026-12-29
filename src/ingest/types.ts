import type { KeyDate } from '@/db/schema';
import type { CategorySlug, EducationLevel, ParticipationMode, Subcategory } from '@/lib/taxonomy';

/** What every adapter produces, whatever the source looks like. Unknown facts stay null. */
export type NormalizedOpportunity = {
  externalId: string;
  sourceUrl: string;
  sourceUpdatedAt: Date | null;

  title: string;
  organization: string;
  category: CategorySlug;
  subcategory: Subcategory;
  description: string | null;
  descriptionOrigin: 'source' | 'reviewer';
  officialUrl: string;
  applicationUrl: string | null;

  locationText: string | null;
  city: string | null;
  region: string | null;
  countries: string[];
  participationMode: ParticipationMode;

  eligibilityScope: 'global' | 'global_except' | 'countries' | 'unspecified';
  eligibilityCountries: string[];
  excludedCountries: string[];
  educationLevels: EducationLevel[];
  gradYearMin: number | null;
  gradYearMax: number | null;
  minYearsCompleted: number | null;
  yearsCompletedBy: number | null;
  minAge: number | null;
  eligibilityNotes: string | null;
  eligibilityComplete: boolean;
  workAuthorization: string | null;
  experienceRequirements: string | null;
  beginnerFriendly: boolean | null;
  skills: string[];

  compensationType: 'paid' | 'unpaid' | 'not_disclosed' | 'not_applicable';
  compensationDetails: string | null;
  compensationMin: string | null;
  compensationMax: string | null;
  compensationCurrency: string | null;
  compensationInterval: string | null;
  feeStatus: 'free' | 'paid' | 'not_specified';
  feeDetails: string | null;
  benefits: string[];
  prizeDetails: string | null;
  teamMin: number | null;
  teamMax: number | null;
  themes: string[];
  requiredDocuments: string[];
  applicationInstructions: string | null;
  duration: string | null;

  opensOn: string | null;
  opensAt: Date | null;
  deadlineKind: 'exact' | 'date_only' | 'rolling' | 'not_confirmed';
  deadlineOn: string | null;
  deadlineAt: Date | null;
  deadlineTimezone: string | null;
  deadlineNote: string | null;
  eventStart: string | null;
  eventEnd: string | null;
  eventStartAt: Date | null;
  keyDates: KeyDate[];

  openEvidence: 'open' | 'not_yet_open' | null;
  verificationStatus: 'verified' | 'needs_verification';
  verificationMethod: string;
  verificationNote: string | null;
  /** When the facts were read from the source. */
  verifiedAt: Date;
};

export type SourceDefinition = {
  id: string;
  name: string;
  homepage: string;
  sourceType: 'employer_feed' | 'contest_platform' | 'open_dataset' | 'reviewed_registry' | 'community';
  isOfficial: boolean;
  retrievalMethod: string;
  adapter: string;
  config: Record<string, unknown>;
  permissionNote: string;
  documentationUrl: string | null;
  syncIntervalMinutes: number;
  staleAfterHours: number;
  /** Has no adapter and is never synchronized. */
  manual?: boolean;
  /** Why this source is no longer read. It stays listed, turned off, so the history is not lost. */
  retired?: string;
};

export type FetchedDocument = { url: string; body: string; retrievedAt: Date };

/** How bytes arrive. Live HTTP in production; saved responses in tests and replays. */
export interface Transport {
  readonly kind: 'live' | 'snapshot';
  readonly requests: number;
  get(url: string): Promise<FetchedDocument>;
}

export type AdapterResult = {
  /** Records the source returned, before filtering. */
  received: number;
  items: NormalizedOpportunity[];
  /** Records that were relevant but unusable, with the reason. */
  rejected: { externalId: string; reason: string }[];
};

export interface SourceAdapter {
  readonly name: string;
  run(source: { name: string; homepage: string; config: Record<string, unknown> }, transport: Transport, now: Date): Promise<AdapterResult>;
}

export class SourceError extends Error {
  constructor(message: string, readonly kind: 'network' | 'http' | 'rate_limited' | 'format' | 'refused', readonly retryable = false) {
    super(message);
    this.name = 'SourceError';
  }
}
