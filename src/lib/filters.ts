import { REGIONS, type SearchQuery } from '@/contracts';
import { CATEGORY_DEFAULTS, PARTICIPATION_MODES, SUBCATEGORIES } from './taxonomy';

/** The tick-box filters, with the words shown beside them. */
export const FLAGS = {
  eligible: 'Hide ones my profile rules out', closing: 'Closes within 7 days', free: 'No participation fee', paid: 'Pays or gives a stipend',
  beginner: 'Says beginners are welcome', verified: 'Verified recently', past: 'Include closed and expired',
} as const;

/** The address of a search, with some values changed. The page number is kept only when given. */
export function searchHref(path: string, f: SearchQuery, change: Partial<Record<keyof SearchQuery, unknown>> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, page: null, ...change })) {
    if (Array.isArray(v)) v.forEach((x) => p.append(k, String(x)));
    else if (v === true) p.set(k, '1');
    else if (v && v !== 'any') p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export type ActiveFilter = { label: string; without: Partial<Record<keyof SearchQuery, unknown>> };

/** One entry for each thing narrowing the results, with the change that removes just that one. */
export function activeFilters(f: SearchQuery): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (f.q) out.push({ label: `Search: ${f.q}`, without: { q: '' } });
  if (f.region !== 'any') out.push({ label: REGIONS[f.region], without: { region: 'any' } });
  const many = <T extends string>(key: 'category' | 'field' | 'mode', values: T[], name: (v: T) => string) => {
    for (const value of values) out.push({ label: name(value), without: { [key]: values.filter((x) => x !== value) } });
  };
  many('category', f.category, (c) => CATEGORY_DEFAULTS[c].plural);
  many('field', f.field, (s) => SUBCATEGORIES[s]);
  many('mode', f.mode, (m) => PARTICIPATION_MODES[m]);
  if (f.place) out.push({ label: `Place: ${f.place}`, without: { place: '' } });
  if (f.skill) out.push({ label: `Skill: ${f.skill}`, without: { skill: '' } });
  for (const k of Object.keys(FLAGS) as (keyof typeof FLAGS)[]) if (f[k]) out.push({ label: FLAGS[k], without: { [k]: false } });
  return out;
}
