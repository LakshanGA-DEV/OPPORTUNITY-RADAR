import { hostOf, KNOWN_PLATFORMS, SHORTENERS, siteOf } from './url';

export type ListingWarning = { code: string; message: string };

/**
 * Factual cautions about a listing. Each one states what was observed and what to check.
 * Nothing here calls an organization fraudulent.
 */
export function listingWarnings(o: {
  category: string;
  feeStatus: string;
  feeDetails: string | null;
  officialUrl: string;
  applicationUrl: string | null;
  verificationStatus: string;
  description?: string | null;
}): ListingWarning[] {
  const out: ListingWarning[] = [];
  if (o.feeStatus === 'paid' && (o.category === 'internship' || o.category === 'ambassador' || o.category === 'research')) {
    out.push({ code: 'fee', message: `This listing asks applicants to pay${o.feeDetails ? ` (${o.feeDetails})` : ''}. Confirm the fee with the organizer directly before paying.` });
  }
  const apply = o.applicationUrl;
  if (apply) {
    const host = hostOf(apply);
    const site = siteOf(apply);
    if (host && SHORTENERS.has(host)) {
      out.push({ code: 'short_link', message: 'The application link is a shortened address, so its destination is hidden. Open the official page first.' });
    } else if (site && site !== siteOf(o.officialUrl) && !KNOWN_PLATFORMS[site]) {
      out.push({ code: 'other_site', message: `The application form is on ${host}, a different site from the official page. Check that the official page links to it.` });
    }
    if (apply.startsWith('http://')) out.push({ code: 'insecure', message: 'The application page does not use a secure (HTTPS) connection. Avoid entering personal details there.' });
  }
  if (o.verificationStatus === 'community_submitted') {
    out.push({ code: 'unverified_domain', message: `Another student submitted this. Nobody has checked ${hostOf(o.officialUrl) ?? 'the site'} yet.` });
  }
  if (o.description && /\b(100%|guaranteed)\s+(job|placement|selection|internship)\b/i.test(o.description)) {
    out.push({ code: 'guarantee', message: 'The description promises a guaranteed outcome. Ask the organizer what that is based on.' });
  }
  return out;
}
