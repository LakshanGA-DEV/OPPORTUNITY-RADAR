import type { FieldConflict, Opportunity } from '@/db/schema';

type Values = Partial<Opportunity>;
const FILLABLE = [
  'description', 'applicationUrl', 'locationText', 'city', 'region', 'eligibilityNotes', 'workAuthorization', 'experienceRequirements', 'compensationDetails', 'feeDetails',
  'prizeDetails', 'teamMin', 'teamMax', 'applicationInstructions', 'duration', 'opensOn', 'opensAt', 'eventStart', 'eventEnd', 'eventStartAt', 'minAge', 'gradYearMin', 'gradYearMax', 'beginnerFriendly',
] as const satisfies readonly (keyof Opportunity)[];
const LISTS = ['skills', 'benefits', 'themes', 'requiredDocuments', 'countries', 'educationLevels'] as const satisfies readonly (keyof Opportunity)[];
const UNKNOWN: Partial<Record<keyof Opportunity, string>> = { participationMode: 'unspecified', eligibilityScope: 'unspecified', compensationType: 'not_disclosed', feeStatus: 'not_specified', deadlineKind: 'not_confirmed' };
const DEADLINE = ['deadlineKind', 'deadlineOn', 'deadlineAt', 'deadlineTimezone', 'deadlineNote'] as const;

/**
 * Adds a second source's facts to an existing listing. Gaps are filled; existing facts are kept.
 * A disagreement about the deadline or event dates is recorded for a reviewer instead of being
 * settled silently.
 */
export function mergeInto(base: Opportunity, extra: Values, sourceId: string, seenAt: Date): Values {
  const patch: Record<string, unknown> = {};
  for (const f of FILLABLE) if ((base[f] === null || base[f] === undefined) && extra[f] !== null && extra[f] !== undefined) patch[f] = extra[f];
  for (const f of LISTS) if (base[f].length === 0 && (extra[f]?.length ?? 0) > 0) patch[f] = extra[f];
  for (const f of ['participationMode', 'eligibilityScope', 'compensationType', 'feeStatus'] as const) {
    if (base[f] === UNKNOWN[f] && extra[f] && extra[f] !== UNKNOWN[f]) {
      patch[f] = extra[f];
      if (f === 'eligibilityScope') Object.assign(patch, { eligibilityCountries: extra.eligibilityCountries ?? [], excludedCountries: extra.excludedCountries ?? [] });
    }
  }
  if (base.deadlineKind === 'not_confirmed' && extra.deadlineKind && extra.deadlineKind !== 'not_confirmed') for (const f of DEADLINE) patch[f] = extra[f] ?? null;

  const conflicts: FieldConflict[] = base.conflicts.filter((c) => c.sourceId !== sourceId);
  for (const f of ['deadlineOn', 'eventStart'] as const) {
    if (base[f] && extra[f] && base[f] !== extra[f]) conflicts.push({ field: f, kept: base[f], other: extra[f] ?? null, sourceId, seenAt: seenAt.toISOString() });
  }
  if (JSON.stringify(conflicts) !== JSON.stringify(base.conflicts)) patch.conflicts = conflicts;
  if (conflicts.length > 0 && base.verificationStatus === 'verified') {
    patch.verificationStatus = 'needs_verification';
    patch.verificationNote = 'Two sources give different dates. A reviewer needs to check the official page.';
  }
  for (const locked of base.lockedFields) delete patch[locked];
  return patch as Values;
}
