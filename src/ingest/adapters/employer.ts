import { z } from 'zod';
import { dateIn, endOfDate } from '@/lib/dates';
import { safeHttpUrl } from '@/lib/url';
import { isInternship, modeOf, parsePlace, requirementsIn, skillsIn, statedDeadline, subcategoryOf } from '../extract';
import { htmlToText } from '../text';
import type { AdapterResult, NormalizedOpportunity, SourceAdapter } from '../types';
import { blank, boardConfig, expectShape, parseJson } from './base';

const FEED_METHOD = 'Read from the employer’s own published job feed';

type Posting = {
  externalId: string; title: string; organization: string; url: string; applyUrl: string | null; html: string | null; plain: string | null;
  location: string | null; mode: NormalizedOpportunity['participationMode'] | null; updatedAt: Date | null; deadlineAt: Date | null; retrievedAt: Date;
};

/** Shared mapping for employer job boards. Being listed in the feed is the evidence that a role is open. */
function fromPosting(p: Posting): NormalizedOpportunity {
  // Prefer HTML, which keeps headings and bullets, but only while it still has its blocks: some feeds
  // publish HTML with every line run together beside a clean plain version.
  const structured = /<(p|br|li|div|h[1-6])\b/i.test(p.html ?? '') || !p.plain;
  const description = p.html && structured ? htmlToText(p.html) : (htmlToText(p.plain) ?? htmlToText(p.html));
  const stated = p.deadlineAt ? null : statedDeadline(description);
  // A date that has gone by while the role is still published is out of date, not a reason to call it expired.
  const outdated = stated?.kind === 'date_only' && endOfDate(stated.date, null) <= p.retrievedAt;
  const req = requirementsIn(p.title, description);
  let place = parsePlace(p.location);
  // Some employers write only "In-Office" or "Hybrid" as the location and put the city after the title.
  const suffix = /\s[-–]\s([^-–()]+,\s?[A-Z]{2})\s*$/.exec(p.title)?.[1];
  if (!place.countries.length && suffix && /^\s*(in[- ]office|hybrid|remote|on-?site)?\s*$/i.test(p.location ?? '')) {
    const named = parsePlace(suffix);
    if (named.countries.length) place = named;
  }
  return {
    ...blank(),
    externalId: p.externalId, sourceUrl: p.url, officialUrl: p.url, applicationUrl: p.applyUrl ?? p.url, sourceUpdatedAt: p.updatedAt,
    title: p.title.replace(/\s+/g, ' ').trim(), organization: p.organization, category: 'internship', subcategory: subcategoryOf(p.title),
    description, ...place,
    participationMode: p.mode ?? modeOf(`${p.title} ${p.location ?? ''}`),
    educationLevels: req.educationLevels, gradYearMin: req.gradYearMin, gradYearMax: req.gradYearMax, eligibilityNotes: req.eligibilityNotes,
    workAuthorization: req.workAuthorization, experienceRequirements: req.experienceRequirements, skills: skillsIn(`${p.title}\n${description ?? ''}`),
    duration: req.duration,
    compensationType: req.unpaid ? 'unpaid' : req.compensationSentence ? 'paid' : 'not_disclosed', compensationDetails: req.compensationSentence,
    ...(p.deadlineAt ? { deadlineKind: 'exact' as const, deadlineAt: p.deadlineAt, deadlineOn: dateIn(p.deadlineAt, 'UTC') } : {}),
    ...(stated && !outdated ? { deadlineKind: stated.kind, deadlineOn: stated.date, deadlineNote: `The posting says: “${stated.note}”` } : {}),
    ...(outdated ? { deadlineNote: `The posting still says “${stated.note}”, but the employer keeps it open.` } : {}),
    openEvidence: 'open', verificationStatus: 'verified', verificationMethod: FEED_METHOD, verifiedAt: p.retrievedAt,
  };
}

const wanted = (item: NormalizedOpportunity, skip?: string) => !skip || !item.description?.toLowerCase().includes(skip.toLowerCase());

function validDate(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/* Greenhouse Job Board API: https://developers.greenhouse.io/job-board.html (GET needs no key). */
const greenhouseShape = z.object({
  jobs: z.array(z.object({
    id: z.number(), title: z.string(), absolute_url: z.string(), updated_at: z.string().nullish(), application_deadline: z.string().nullish(),
    content: z.string().nullish(), location: z.object({ name: z.string().nullish() }).nullish(),
  })),
});
export const greenhouse: SourceAdapter = {
  name: 'greenhouse',
  async run(source, transport): Promise<AdapterResult> {
    const cfg = expectShape(boardConfig, source.config, 'Greenhouse source configuration');
    const url = `https://boards-api.greenhouse.io/v1/boards/${cfg.board}/jobs?content=true`;
    const doc = await transport.get(url);
    const { jobs } = expectShape(greenhouseShape, parseJson(doc.body, url), 'Greenhouse feed');
    const result: AdapterResult = { received: jobs.length, items: [], rejected: [] };
    for (const j of jobs) {
      if (!isInternship(j.title)) continue;
      const link = safeHttpUrl(j.absolute_url);
      if (!link) { result.rejected.push({ externalId: String(j.id), reason: 'No usable job link' }); continue; }
      // `content` is HTML whose markup is itself entity-encoded.
      const html = j.content ? j.content.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : null;
      const item = fromPosting({
        externalId: String(j.id), title: j.title, organization: cfg.organization, url: link, applyUrl: link, html, plain: null,
        location: j.location?.name ?? null, mode: null, updatedAt: validDate(j.updated_at), deadlineAt: validDate(j.application_deadline), retrievedAt: doc.retrievedAt,
      });
      if (wanted(item, cfg.skipPhrase)) result.items.push(item);
    }
    return result;
  },
};

/* Lever Postings API: https://github.com/lever/postings-api (published postings are public). */
const leverShape = z.array(z.object({
  id: z.string(), text: z.string(), hostedUrl: z.string(), applyUrl: z.string().nullish(), createdAt: z.number().nullish(),
  country: z.string().nullish(), workplaceType: z.string().nullish(),
  categories: z.object({ location: z.string().nullish(), commitment: z.string().nullish(), allLocations: z.array(z.string()).nullish() }).nullish(),
  description: z.string().nullish(), descriptionPlain: z.string().nullish(), additional: z.string().nullish(), additionalPlain: z.string().nullish(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
  salaryRange: z.object({ min: z.number().nullish(), max: z.number().nullish(), currency: z.string().nullish(), interval: z.string().nullish() }).nullish(),
}));
export const lever: SourceAdapter = {
  name: 'lever',
  async run(source, transport): Promise<AdapterResult> {
    const cfg = expectShape(boardConfig, source.config, 'Lever source configuration');
    const url = `https://api.lever.co/v0/postings/${cfg.board}?mode=json`;
    const doc = await transport.get(url);
    const jobs = expectShape(leverShape, parseJson(doc.body, url), 'Lever feed');
    const result: AdapterResult = { received: jobs.length, items: [], rejected: [] };
    for (const j of jobs) {
      if (!isInternship(j.text, j.categories?.commitment)) continue;
      const link = safeHttpUrl(j.hostedUrl);
      if (!link) { result.rejected.push({ externalId: j.id, reason: 'No usable job link' }); continue; }
      const html = [j.description, ...(j.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join('\n');
      const locations = j.categories?.allLocations?.length ? j.categories.allLocations.join('; ') : (j.categories?.location ?? null);
      const mode = j.workplaceType === 'remote' ? 'remote' : j.workplaceType === 'hybrid' ? 'hybrid' : j.workplaceType === 'on-site' || j.workplaceType === 'onsite' ? 'onsite' : null;
      const item = fromPosting({
        externalId: j.id, title: j.text, organization: cfg.organization, url: link, applyUrl: safeHttpUrl(j.applyUrl), html, plain: [j.descriptionPlain, j.additionalPlain].filter(Boolean).join('\n\n') || null,
        location: locations, mode, updatedAt: null, deadlineAt: null, retrievedAt: doc.retrievedAt,
      });
      if (j.country && !item.countries.includes(j.country)) item.countries.push(j.country);
      if (j.salaryRange?.currency && (j.salaryRange.min || j.salaryRange.max)) {
        Object.assign(item, {
          compensationType: 'paid', compensationMin: j.salaryRange.min?.toFixed(2) ?? null, compensationMax: j.salaryRange.max?.toFixed(2) ?? null,
          compensationCurrency: j.salaryRange.currency, compensationInterval: j.salaryRange.interval?.replace(/-/g, ' ') ?? null,
        });
      }
      if (wanted(item, cfg.skipPhrase)) result.items.push(item);
    }
    return result;
  },
};

/* Ashby public job posting API: https://developers.ashbyhq.com/docs/public-job-posting-api */
const ashbyShape = z.object({
  jobs: z.array(z.object({
    id: z.string().nullish(), title: z.string(), jobUrl: z.string(), applyUrl: z.string().nullish(), employmentType: z.string().nullish(), isListed: z.boolean().nullish(),
    location: z.string().nullish(), secondaryLocations: z.array(z.object({ location: z.string().nullish() })).nullish(), workplaceType: z.string().nullish(),
    address: z.object({ postalAddress: z.object({ addressCountry: z.string().nullish() }).nullish() }).nullish(),
    descriptionHtml: z.string().nullish(), descriptionPlain: z.string().nullish(), publishedAt: z.string().nullish(),
    compensation: z.object({ compensationTierSummary: z.string().nullish() }).nullish(),
  })),
});
export const ashby: SourceAdapter = {
  name: 'ashby',
  async run(source, transport): Promise<AdapterResult> {
    const cfg = expectShape(boardConfig, source.config, 'Ashby source configuration');
    const url = `https://api.ashbyhq.com/posting-api/job-board/${cfg.board}?includeCompensation=true`;
    const doc = await transport.get(url);
    const { jobs } = expectShape(ashbyShape, parseJson(doc.body, url), 'Ashby feed');
    const result: AdapterResult = { received: jobs.length, items: [], rejected: [] };
    for (const j of jobs) {
      // Unlisted postings are only meant to be reached by direct link.
      if (j.isListed === false || !isInternship(j.title, j.employmentType)) continue;
      const link = safeHttpUrl(j.jobUrl);
      const externalId = j.id ?? link?.split('/').pop() ?? '';
      if (!link || !externalId) { result.rejected.push({ externalId: externalId || j.title, reason: 'No usable job link' }); continue; }
      const mode = { Remote: 'remote', Hybrid: 'hybrid', OnSite: 'onsite' }[j.workplaceType ?? ''] as 'remote' | 'hybrid' | 'onsite' | undefined;
      const item = fromPosting({
        externalId, title: j.title, organization: cfg.organization, url: link, applyUrl: safeHttpUrl(j.applyUrl), html: j.descriptionHtml ?? null, plain: j.descriptionPlain ?? null,
        location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean).join('; ') || null,
        mode: mode ?? null, updatedAt: validDate(j.publishedAt), deadlineAt: null, retrievedAt: doc.retrievedAt,
      });
      if (j.address?.postalAddress?.addressCountry) {
        const extra = parsePlace(j.address.postalAddress.addressCountry).countries[0];
        if (extra && !item.countries.includes(extra)) item.countries.push(extra);
      }
      if (j.compensation?.compensationTierSummary) Object.assign(item, { compensationType: 'paid', compensationDetails: j.compensation.compensationTierSummary });
      if (wanted(item, cfg.skipPhrase)) result.items.push(item);
    }
    return result;
  },
};
