import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { dateIn, isIsoDate, isTimezone, zonedToInstant } from '@/lib/dates';
import { CATEGORY_SLUGS, EDUCATION_LEVELS, PARTICIPATION_MODES, SUBCATEGORIES } from '@/lib/taxonomy';
import { safeHttpUrl } from '@/lib/url';
import type { AdapterResult, SourceAdapter } from '../types';
import { blank, expectShape } from './base';

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]];
const isoDate = z.string().refine(isIsoDate, 'Use YYYY-MM-DD');
const link = z.string().refine((v) => safeHttpUrl(v) !== null, 'Use a full http(s) address');
/** A moment in the organizer's own timezone. `time` is left out when the organizer gave only a date. */
const moment = z.object({ date: isoDate, time: z.string().regex(/^\d{2}:\d{2}$/).optional() }).strict();

/** A program someone checked by hand against the organizer's page. See docs/CURATION.md. */
export const registryEntry = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3), organization: z.string().min(2), category: z.enum(CATEGORY_SLUGS), subcategory: z.enum(keys(SUBCATEGORIES)),
  summary: z.string().min(20).max(1200),
  officialUrl: link, applicationUrl: link.nullable(),
  /** When a person last read the official page, and which pages were read. */
  checkedAt: z.iso.datetime(), evidence: z.array(link).min(1),
  state: z.enum(['open', 'not_yet_open', 'unconfirmed']),
  timezone: z.string().refine(isTimezone).nullable().default(null),
  opens: moment.optional(), deadline: moment.optional(), rolling: z.boolean().default(false), deadlineNote: z.string().optional(),
  event: z.object({ start: isoDate, end: isoDate }).strict().optional(),
  keyDates: z.array(z.object({ label: z.string(), date: isoDate, note: z.string().optional() })).default([]),
  location: z.object({ text: z.string(), city: z.string().optional(), region: z.string().optional(), countries: z.array(z.string().length(2)).default([]) }).optional(),
  mode: z.enum(keys(PARTICIPATION_MODES)).default('unspecified'),
  eligibility: z.object({
    scope: z.enum(['global', 'global_except', 'countries', 'unspecified']).default('unspecified'), countries: z.array(z.string().length(2)).default([]), excluded: z.array(z.string().length(2)).default([]),
    levels: z.array(z.enum(keys(EDUCATION_LEVELS))).default([]), minYearsCompleted: z.number().int().optional(), yearsCompletedBy: z.number().int().optional(),
    minAge: z.number().int().optional(), notes: z.string().optional(), complete: z.boolean().default(false),
  }).strict(),
  compensation: z.object({ type: z.enum(['paid', 'unpaid', 'not_disclosed', 'not_applicable']), details: z.string().optional() }).strict().default({ type: 'not_disclosed' }),
  fee: z.object({ status: z.enum(['free', 'paid', 'not_specified']), details: z.string().optional() }).strict().default({ status: 'not_specified' }),
  benefits: z.array(z.string()).default([]), prizes: z.string().optional(), team: z.object({ min: z.number().int(), max: z.number().int() }).strict().optional(),
  themes: z.array(z.string()).default([]), skills: z.array(z.string()).default([]), documents: z.array(z.string()).default([]), howToApply: z.string().optional(),
  duration: z.string().optional(), beginnerFriendly: z.boolean().optional(),
}).strict().superRefine((e, ctx) => {
  if ((e.deadline?.time || e.opens?.time) && !e.timezone) ctx.addIssue({ code: 'custom', message: 'A time needs the organizer’s timezone' });
  if (e.rolling && e.deadline) ctx.addIssue({ code: 'custom', message: 'A rolling program cannot also have a deadline' });
});
export type RegistryEntry = z.infer<typeof registryEntry>;

export const registry: SourceAdapter = {
  name: 'registry',
  async run(source): Promise<AdapterResult> {
    const cfg = expectShape(z.object({ file: z.string().regex(/^[a-z0-9-]+\.json$/) }), source.config, 'Registry source configuration');
    const dir = process.env.REGISTRY_DIR ?? path.join(process.cwd(), 'data', 'curated');
    const rows = expectShape(z.array(z.unknown()), JSON.parse(await readFile(path.join(dir, cfg.file), 'utf8')), 'Program registry');
    const result: AdapterResult = { received: rows.length, items: [], rejected: [] };
    for (const row of rows) {
      const parsed = registryEntry.safeParse(row);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        result.rejected.push({ externalId: String((row as { id?: unknown })?.id ?? 'unknown'), reason: `${issue?.path.join('.')}: ${issue?.message}` });
        continue;
      }
      const e = parsed.data;
      const at = (m?: { date: string; time?: string }) => (m?.time && e.timezone ? zonedToInstant(m.date, m.time, e.timezone) : null);
      const deadlineAt = at(e.deadline);
      result.items.push({
        ...blank(),
        externalId: e.id, sourceUrl: e.evidence[0]!, officialUrl: e.officialUrl, applicationUrl: e.applicationUrl,
        title: e.title, organization: e.organization, category: e.category, subcategory: e.subcategory, description: e.summary, descriptionOrigin: 'reviewer',
        locationText: e.location?.text ?? null, city: e.location?.city ?? null, region: e.location?.region ?? null, countries: e.location?.countries ?? [], participationMode: e.mode,
        eligibilityScope: e.eligibility.scope, eligibilityCountries: e.eligibility.countries, excludedCountries: e.eligibility.excluded, educationLevels: e.eligibility.levels,
        minYearsCompleted: e.eligibility.minYearsCompleted ?? null, yearsCompletedBy: e.eligibility.yearsCompletedBy ?? null, minAge: e.eligibility.minAge ?? null,
        eligibilityNotes: e.eligibility.notes ?? null, eligibilityComplete: e.eligibility.complete,
        compensationType: e.compensation.type, compensationDetails: e.compensation.details ?? null, feeStatus: e.fee.status, feeDetails: e.fee.details ?? null,
        benefits: e.benefits, prizeDetails: e.prizes ?? null, teamMin: e.team?.min ?? null, teamMax: e.team?.max ?? null, themes: e.themes, skills: e.skills,
        requiredDocuments: e.documents, applicationInstructions: e.howToApply ?? null, duration: e.duration ?? null, beginnerFriendly: e.beginnerFriendly ?? null,
        opensOn: e.opens?.date ?? null, opensAt: at(e.opens),
        deadlineKind: e.rolling ? 'rolling' : e.deadline ? (deadlineAt ? 'exact' : 'date_only') : 'not_confirmed',
        deadlineOn: e.deadline ? (deadlineAt && e.timezone ? dateIn(deadlineAt, e.timezone) : e.deadline.date) : null,
        deadlineAt, deadlineTimezone: e.timezone, deadlineNote: e.deadlineNote ?? null, eventStart: e.event?.start ?? null, eventEnd: e.event?.end ?? null, keyDates: e.keyDates,
        openEvidence: e.state === 'unconfirmed' ? null : e.state, verificationStatus: 'verified', verificationMethod: 'A reviewer read the organizer’s official page', verifiedAt: new Date(e.checkedAt),
      });
    }
    return result;
  },
};
