import { z } from 'zod';
import { isIsoDate, isTimezone } from '@/lib/dates';
import { APPLICATION_STATUSES, CATEGORY_SLUGS, COUNTRIES, EDUCATION_LEVELS, PARTICIPATION_MODES, SUBCATEGORIES } from '@/lib/taxonomy';
import { safeHttpUrl } from '@/lib/url';

/** Request and response types shared by the API, the pages and the tests. */

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]];
const isoDate = z.string().refine(isIsoDate, 'Enter a real date');
const trimmed = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const optionalText = (max: number) => trimmed(max).transform((s) => s || null).nullable();
const tags = (max: number) => z.array(trimmed(60).min(1)).max(max).transform((a) => [...new Set(a)]);
const country = z.string().refine((c) => c in COUNTRIES, 'Choose a country from the list');
const webLink = trimmed(2000).refine((v) => safeHttpUrl(v) !== null, 'Enter a full web address starting with https://');

export const applicationStatus = z.enum(keys(APPLICATION_STATUSES));

export const saveRequest = z.object({ opportunityId: z.uuid(), saved: z.boolean() }).strict();
export const searchRequest = z.object({ query: trimmed(1000).min(1) }).strict();
export const trackRequest = z.object({ opportunityId: z.uuid(), status: applicationStatus.default('interested') }).strict();
export const applicationPatch = z.object({
  status: applicationStatus.optional(), appliedOn: isoDate.nullable().optional(), notes: optionalText(5000).optional(), nextAction: optionalText(300).optional(), nextActionOn: isoDate.nullable().optional(),
}).strict().refine((o) => Object.keys(o).length > 0, 'Nothing to change');
export const checklistAdd = z.object({ label: trimmed(120).min(1, 'Name the document') }).strict();
export const checklistPatch = z.object({ done: z.boolean() }).strict();

export const profileRequest = z.object({
  name: trimmed(80).min(1, 'Enter your name'), country: country.nullable(), region: optionalText(80), city: optionalText(80), university: optionalText(160), course: optionalText(120),
  educationLevel: z.enum(keys(EDUCATION_LEVELS)).nullable(), graduationYear: z.number().int().min(2000).max(2045).nullable(), programYears: z.number().int().min(1).max(8).nullable(), isAdult: z.boolean().nullable(),
  skills: tags(40), interests: z.array(z.enum(keys(SUBCATEGORIES))).max(16), preferredCategories: z.array(z.enum(CATEGORY_SLUGS)).max(6), preferredLocations: tags(10),
  remotePreference: z.enum(['any', 'remote_only', 'prefer_remote', 'prefer_onsite']), timezone: z.string().refine(isTimezone, 'Choose a timezone from the list'),
  remindersEnabled: z.boolean(), reminderHours: z.array(z.number().int().min(1).max(24 * 60)).max(6),
}).strict();
export type ProfileRequest = z.infer<typeof profileRequest>;

export const reminderRequest = z.object({ opportunityId: z.uuid(), hours: z.array(z.number().int().min(1).max(24 * 60)).max(6) }).strict();

export const submissionRequest = z.object({
  title: trimmed(200).min(4, 'Enter the opportunity’s name'), organization: trimmed(160).min(2, 'Enter who runs it'), category: z.enum(CATEGORY_SLUGS), officialUrl: webLink, deadlineOn: isoDate.nullable(), notes: optionalText(1000),
}).strict();
export const REPORT_REASONS = { wrong_deadline: 'The deadline is wrong', wrong_details: 'Other details are wrong', closed: 'It is already closed', broken_link: 'A link is broken', suspicious: 'It looks fraudulent or misleading', other: 'Something else' } as const;
export const reportRequest = z.object({ opportunityId: z.uuid(), reason: z.enum(keys(REPORT_REASONS)), details: optionalText(1000) }).strict();

/* Administration */
export const adminListingRequest = z.discriminatedUnion('action', [
  z.object({ action: z.literal('verify'), note: optionalText(500) }).strict(),
  z.object({ action: z.literal('needs_verification'), note: optionalText(500) }).strict(),
  z.object({ action: z.literal('reject'), note: trimmed(500).min(3, 'Say why it is rejected') }).strict(),
  z.object({ action: z.literal('close') }).strict(),
  z.object({ action: z.literal('reopen') }).strict(),
  z.object({
    action: z.literal('edit'),
    fields: z.object({
      title: trimmed(300).min(3), organization: trimmed(200).min(1), category: z.enum(CATEGORY_SLUGS), applicationUrl: webLink.nullable(), officialUrl: webLink, locationText: optionalText(200), participationMode: z.enum(keys(PARTICIPATION_MODES)),
      eligibilityNotes: optionalText(2000), feeStatus: z.enum(['free', 'paid', 'not_specified']), feeDetails: optionalText(300), compensationType: z.enum(['paid', 'unpaid', 'not_disclosed', 'not_applicable']), compensationDetails: optionalText(500),
      deadline: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('not_confirmed') }).strict(), z.object({ kind: z.literal('rolling') }).strict(), z.object({ kind: z.literal('date_only'), date: isoDate }).strict(),
        z.object({ kind: z.literal('exact'), date: isoDate, time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM'), timezone: z.string().refine(isTimezone, 'Unknown timezone') }).strict(),
      ]),
    }).strict().partial().refine((f) => Object.keys(f).length > 0, 'Nothing to change'),
  }).strict(),
]);
export type AdminListingRequest = z.infer<typeof adminListingRequest>;
export const adminSourceRequest = z.discriminatedUnion('action', [z.object({ action: z.literal('sync') }).strict(), z.object({ action: z.literal('enable') }).strict(), z.object({ action: z.literal('disable') }).strict()]);
export const adminSubmissionRequest = z.discriminatedUnion('action', [z.object({ action: z.literal('approve'), note: optionalText(500) }).strict(), z.object({ action: z.literal('reject'), note: trimmed(500).min(3, 'Say why it is rejected') }).strict()]);
export const adminDuplicateRequest = z.discriminatedUnion('action', [z.object({ action: z.literal('merge'), keepId: z.uuid() }).strict(), z.object({ action: z.literal('distinct') }).strict()]);
export const adminReportRequest = z.object({ status: z.enum(['resolved', 'dismissed']) }).strict();
export const adminCategoryRequest = z.object({ name: trimmed(60).min(2), plural: trimmed(60).min(2), description: trimmed(200).min(2), visible: z.boolean() }).strict();

/* Search */
const many = <T extends string>(values: readonly [T, ...T[]]) => z.preprocess((v) => (v === undefined || v === '' ? [] : Array.isArray(v) ? v : [v]), z.array(z.enum(values).or(z.literal('__skip')).catch('__skip' as never)).transform((a) => a.filter((x) => (x as string) !== '__skip') as T[]));
const flag = z.preprocess((v) => v === '1' || v === 'true', z.boolean());
export const SORTS = { relevance: 'Best match', deadline: 'Closing soonest', newest: 'Newest found' } as const;
export const REGIONS = { any: 'Anywhere', india: 'In India', international: 'Outside India', open_to_india: 'Accepts applicants from India' } as const;

/** Unknown or malformed values fall back to defaults, so a hand-edited address never breaks the page. */
export const searchQuery = z.object({
  q: z.string().trim().max(200).catch('').default(''), category: many(CATEGORY_SLUGS), field: many(keys(SUBCATEGORIES)), mode: many(['remote', 'hybrid', 'onsite'] as const),
  region: z.enum(keys(REGIONS)).catch('any').default('any'), place: z.string().trim().max(80).catch('').default(''), skill: z.string().trim().max(60).catch('').default(''),
  free: flag, paid: flag, closing: flag, beginner: flag, verified: flag, past: flag, eligible: flag,
  sort: z.enum(keys(SORTS)).optional().catch(undefined), page: z.coerce.number().int().min(1).max(500).catch(1).default(1),
});
export type SearchQuery = z.infer<typeof searchQuery>;
