/** Shared vocabulary. Kept free of server imports so the browser can use it too. */

export const CATEGORY_SLUGS = ['internship', 'hackathon', 'ambassador', 'research', 'builder', 'event'] as const;
export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

/** Starting labels. Administrators can rename, describe, reorder or hide categories in the database. */
export const CATEGORY_DEFAULTS: Record<CategorySlug, { name: string; plural: string; description: string; path: string }> = {
  internship: { name: 'Internship', plural: 'Internships', description: 'Roles published on employers’ own hiring systems.', path: '/internships' },
  hackathon: { name: 'Hackathon or contest', plural: 'Hackathons and contests', description: 'Hackathons, coding contests and innovation challenges.', path: '/hackathons' },
  ambassador: { name: 'Student ambassador', plural: 'Student ambassador programs', description: 'Campus and community leadership programs.', path: '/ambassadors' },
  research: { name: 'Research or fellowship', plural: 'Research and fellowships', description: 'Summer research, fellowships and mentorships.', path: '/research' },
  builder: { name: 'Builder program', plural: 'Builder programs', description: 'Open-source programs, cloud credits and developer tools.', path: '/builders' },
  event: { name: 'Developer event', plural: 'Developer events', description: 'Conferences and community events.', path: '/events' },
};

export const SUBCATEGORIES = {
  software: 'Software engineering',
  ai_ml: 'AI and machine learning',
  data: 'Data science and analytics',
  research: 'Research',
  security: 'Cybersecurity',
  web_mobile: 'Web and mobile',
  design: 'Design',
  product: 'Product',
  business: 'Business and operations',
  hardware: 'Hardware and embedded',
  coding_contest: 'Coding contests',
  hackathon: 'Hackathons',
  open_source: 'Open source',
  cloud_credits: 'Cloud credits and tools',
  conference: 'Conferences',
  other: 'Other',
} as const;
export type Subcategory = keyof typeof SUBCATEGORIES;

export const PARTICIPATION_MODES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site', unspecified: 'Not specified' } as const;
export type ParticipationMode = keyof typeof PARTICIPATION_MODES;

export const EDUCATION_LEVELS = {
  high_school: 'High school',
  diploma: 'Diploma',
  bachelors: 'Bachelor’s',
  masters: 'Master’s',
  phd: 'PhD',
} as const;
export type EducationLevel = keyof typeof EDUCATION_LEVELS;

export const APPLICATION_STATUSES = {
  interested: 'Interested',
  preparing: 'Preparing',
  applied: 'Applied',
  assessment: 'Assessment',
  interview: 'Interview',
  accepted: 'Accepted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
} as const;
export type ApplicationStatus = keyof typeof APPLICATION_STATUSES;
export const TERMINAL_APPLICATION_STATUSES: readonly ApplicationStatus[] = ['accepted', 'rejected', 'withdrawn'];

/** Time relation of a listing right now. Always computed, never stored. */
export const AVAILABILITY = {
  open: 'Open',
  upcoming: 'Opens later',
  unconfirmed: 'Opening not confirmed',
  closed: 'Closed',
  expired: 'Expired',
} as const;
export type Availability = keyof typeof AVAILABILITY;

export const VERIFICATION = {
  verified: 'Verified',
  needs_verification: 'Needs verification',
  community_submitted: 'Community submitted',
  rejected: 'Rejected',
} as const;
export type Verification = keyof typeof VERIFICATION;

export const DEFAULT_REMINDER_HOURS = [168, 72, 24] as const;
export const DEFAULT_COUNTRY = 'IN';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const COUNTRIES: Record<string, string> = {
  IN: 'India', US: 'United States', GB: 'United Kingdom', CA: 'Canada', DE: 'Germany', FR: 'France', NL: 'Netherlands',
  CH: 'Switzerland', FI: 'Finland', SE: 'Sweden', NO: 'Norway', DK: 'Denmark', IE: 'Ireland', ES: 'Spain', PT: 'Portugal',
  IT: 'Italy', AT: 'Austria', BE: 'Belgium', PL: 'Poland', CZ: 'Czechia', RO: 'Romania', RS: 'Serbia', HU: 'Hungary',
  GR: 'Greece', TR: 'Türkiye', IL: 'Israel', AE: 'United Arab Emirates', SA: 'Saudi Arabia', SG: 'Singapore', MY: 'Malaysia',
  ID: 'Indonesia', TH: 'Thailand', VN: 'Vietnam', PH: 'Philippines', JP: 'Japan', KR: 'South Korea', CN: 'China', TW: 'Taiwan',
  HK: 'Hong Kong', AU: 'Australia', NZ: 'New Zealand', BR: 'Brazil', MX: 'Mexico', AR: 'Argentina', CO: 'Colombia', CL: 'Chile',
  ZA: 'South Africa', KE: 'Kenya', NG: 'Nigeria', EG: 'Egypt', LK: 'Sri Lanka', BD: 'Bangladesh', NP: 'Nepal', PK: 'Pakistan',
  RU: 'Russia', BY: 'Belarus', UA: 'Ukraine', LU: 'Luxembourg', EE: 'Estonia', LT: 'Lithuania', LV: 'Latvia', BG: 'Bulgaria',
  HR: 'Croatia', SI: 'Slovenia', SK: 'Slovakia', IS: 'Iceland', QA: 'Qatar',
};
export const countryName = (code: string | null | undefined) => (code ? (COUNTRIES[code] ?? code) : null);

/** A program can be open all year. An employer's "rolling basis" only means there is no fixed date: it closes when filled. */
export const rollingLabel = (category: string) => (category === 'internship' ? 'Rolling, no fixed date' : 'Open all year');
