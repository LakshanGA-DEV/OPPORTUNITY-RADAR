/** URL rules shared by ingestion, deduplication and safety warnings. */

const TRACKING = /^(utm_|gh_src$|gh_jid_src$|lever-|ref$|referrer$|source$|src$|fbclid$|gclid$|mc_|igsh$|lb$|si$)/i;

export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** One spelling per page: no tracking parameters, fragment, "www." or trailing slash. */
export function canonicalizeUrl(value: string): string {
  const url = new URL(value.trim());
  url.protocol = 'https:';
  url.hash = '';
  url.port = '';
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  const kept = [...url.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  url.search = new URLSearchParams(kept).toString();
  url.pathname = url.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  return url.toString();
}

export const hostOf = (value: string) => {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};

const TWO_PART_SUFFIX = /\.(co|ac|com|org|net|gov|edu|res|nic)\.[a-z]{2}$/;
export function siteOf(value: string): string | null {
  const host = hostOf(value);
  if (!host) return null;
  return host.split('.').slice(TWO_PART_SUFFIX.test(host) ? -3 : -2).join('.');
}

/** Hiring and registration platforms that organizers commonly hand applicants to. */
export const KNOWN_PLATFORMS: Record<string, string> = {
  'greenhouse.io': 'Greenhouse', 'lever.co': 'Lever', 'ashbyhq.com': 'Ashby', 'smartrecruiters.com': 'SmartRecruiters',
  'myworkdayjobs.com': 'Workday', 'unstop.com': 'Unstop', 'devfolio.co': 'Devfolio', 'dorahacks.io': 'DoraHacks',
  'devpost.com': 'Devpost', 'hackerearth.com': 'HackerEarth', 'mlh.io': 'MLH', 'mlh.com': 'MLH',
};
export const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'cutt.ly', 'rb.gy', 'is.gd', 'shorturl.at', 'ow.ly', 'dub.sh']);
