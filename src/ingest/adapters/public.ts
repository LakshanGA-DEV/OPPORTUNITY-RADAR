import { z } from 'zod';
import { addDays, isIsoDate } from '@/lib/dates';
import { safeHttpUrl } from '@/lib/url';
import { countryCode } from '../extract';
import { SourceError } from '../types';
import type { AdapterResult, NormalizedOpportunity, SourceAdapter } from '../types';
import { blank, expectShape, parseJson } from './base';

/* Codeforces API: https://codeforces.com/apiHelp (anonymous, at most one call per two seconds). */
const codeforcesShape = z.object({
  status: z.string(), comment: z.string().optional(),
  result: z.array(z.object({ id: z.number(), name: z.string(), type: z.string(), phase: z.string(), durationSeconds: z.number(), startTimeSeconds: z.number().optional() })).optional(),
});
const FORMATS: Record<string, string> = { CF: 'Codeforces scoring', ICPC: 'ICPC-style scoring', IOI: 'IOI-style scoring' };

export const codeforces: SourceAdapter = {
  name: 'codeforces',
  async run(source, transport, now): Promise<AdapterResult> {
    const url = 'https://codeforces.com/api/contest.list?gym=false';
    const doc = await transport.get(url);
    const data = expectShape(codeforcesShape, parseJson(doc.body, url), 'Codeforces contest list');
    if (data.status !== 'OK' || !data.result) throw new Error(`Codeforces answered ${data.status}: ${data.comment ?? 'no comment'}`);
    const result: AdapterResult = { received: data.result.length, items: [], rejected: [] };
    for (const c of data.result) {
      if (c.phase !== 'BEFORE' || !c.startTimeSeconds) continue;
      const start = new Date(c.startTimeSeconds * 1000);
      if (start <= now) continue;
      const end = new Date(start.getTime() + c.durationSeconds * 1000);
      const hours = c.durationSeconds / 3600;
      const page = `https://codeforces.com/contests/${c.id}`;
      result.items.push({
        ...blank(),
        externalId: String(c.id), sourceUrl: page, officialUrl: page, applicationUrl: page,
        title: c.name.trim(), organization: source.name, category: 'hackathon', subcategory: 'coding_contest',
        description: `Online programming contest, ${hours % 1 === 0 ? hours : hours.toFixed(1)} hours, ${FORMATS[c.type] ?? c.type}. Codeforces lists it as not started. Open the contest page for registration and division rules.`,
        descriptionOrigin: 'reviewer', participationMode: 'remote', compensationType: 'not_applicable',
        eventStart: start.toISOString().slice(0, 10), eventEnd: end.toISOString().slice(0, 10), eventStartAt: start, skills: ['Algorithms'],
        duration: `${hours % 1 === 0 ? hours : hours.toFixed(1)} hours`,
        deadlineNote: 'The contest API gives the start time but not when registration closes.',
        openEvidence: null, verificationStatus: 'verified', verificationMethod: 'Read from the official Codeforces API', verifiedAt: doc.retrievedAt,
      });
    }
    return result;
  },
};

/* confs.tech open dataset, MIT licence: https://github.com/tech-conferences/conference-data */
const conferenceShape = z.array(z.object({
  name: z.string(), url: z.string(), startDate: z.string(), endDate: z.string().nullish(), city: z.string().nullish(), country: z.string().nullish(),
  online: z.boolean().nullish(), locales: z.string().nullish(), cfpUrl: z.string().nullish(), cfpEndDate: z.string().nullish(),
}));
const conferenceConfig = z.object({ topics: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1).max(20), countries: z.array(z.string().length(2)) });

export const conferences: SourceAdapter = {
  name: 'conferences',
  async run(source, transport, now): Promise<AdapterResult> {
    const cfg = expectShape(conferenceConfig, source.config, 'Conference source configuration');
    const today = now.toISOString().slice(0, 10);
    const result: AdapterResult = { received: 0, items: [], rejected: [] };
    const seen = new Map<string, NormalizedOpportunity>();
    // This year's list still holds the coming weeks; from September next year's events matter too.
    const year = now.getUTCFullYear();
    const years = now.getUTCMonth() >= 8 ? [year, year + 1] : [year];
    let missing: SourceError | null = null;
    let read = 0;
    for (const { topic, y } of years.flatMap((y) => cfg.topics.map((topic) => ({ topic, y })))) {
      const url = `https://raw.githubusercontent.com/tech-conferences/conference-data/main/conferences/${y}/${topic}.json`;
      let doc;
      try {
        doc = await transport.get(url);
      } catch (error) {
        // A topic may have no file for a year yet. Anything else is a real failure.
        if (!(error instanceof SourceError && error.message === 'HTTP 404')) throw error;
        missing = error;
        continue;
      }
      read++;
      const rows = expectShape(conferenceShape, parseJson(doc.body, url), `Conference file ${topic}`);
      result.received += rows.length;
      for (const c of rows) {
        const code = countryCode(c.country);
        const relevant = (code && cfg.countries.includes(code)) || (c.online && (c.locales ?? '').split(',').includes('EN'));
        if (!relevant) continue;
        const link = safeHttpUrl(c.url);
        const externalId = `${c.name}|${c.startDate}`.toLowerCase();
        if (!link || !isIsoDate(c.startDate) || (c.endDate && (!isIsoDate(c.endDate) || c.endDate < c.startDate))) { result.rejected.push({ externalId, reason: 'Missing link or impossible dates' }); continue; }
        if ((c.endDate ?? c.startDate) < addDays(today, -1)) continue;
        const known = seen.get(externalId);
        if (known) { if (!known.themes.includes(topic)) known.themes.push(topic); continue; }
        const cfpOpen = c.cfpEndDate && isIsoDate(c.cfpEndDate) && c.cfpEndDate >= today;
        seen.set(externalId, {
          ...blank(),
          externalId, sourceUrl: 'https://github.com/tech-conferences/conference-data', officialUrl: link, applicationUrl: link,
          title: c.name.trim(), organization: c.name.trim(), category: 'event', subcategory: 'conference',
          description: `Developer conference${c.city ? ` in ${c.city}${c.country ? `, ${c.country}` : ''}` : ''}${c.online ? ', with online attendance' : ''}. Check the event site for ticket prices and student rates.`,
          descriptionOrigin: 'reviewer',
          locationText: c.city ? [c.city, c.country].filter(Boolean).join(', ') : c.online ? 'Online' : null, city: c.city ?? null, countries: code ? [code] : [],
          participationMode: c.online ? (c.city ? 'hybrid' : 'remote') : 'onsite', compensationType: 'not_applicable', themes: [topic],
          eventStart: c.startDate, eventEnd: c.endDate ?? c.startDate,
          keyDates: cfpOpen ? [{ label: 'Talk proposals close', date: c.cfpEndDate!, note: c.cfpUrl ?? undefined }] : [],
          verificationStatus: 'needs_verification', verificationMethod: 'Community-maintained open dataset',
          verificationNote: 'Dates come from a community dataset. Confirm them on the event site.', verifiedAt: doc.retrievedAt,
        });
      }
    }
    if (!read && missing) throw missing;
    result.items = [...seen.values()];
    return result;
  },
};
