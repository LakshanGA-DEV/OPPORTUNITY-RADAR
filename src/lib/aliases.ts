/** Different spellings of one skill or city, so a profile and a listing can meet. */

const SKILL_NAMES: Record<string, string> = {
  ml: 'machine learning', dl: 'deep learning', js: 'javascript', ts: 'typescript', node: 'javascript', nodejs: 'javascript', 'node.js': 'javascript', py: 'python',
  postgres: 'postgresql', mongo: 'mongodb', k8s: 'kubernetes', sklearn: 'scikit-learn', 'scikit learn': 'scikit-learn', golang: 'go', cpp: 'c++', reactjs: 'react', 'react.js': 'react', nextjs: 'next.js',
  llm: 'llms', 'large language models': 'llms', 'natural language processing': 'nlp', gcp: 'google cloud', 'amazon web services': 'aws', tf: 'tensorflow', powerbi: 'power bi',
  dsa: 'algorithms', 'data structures and algorithms': 'algorithms', huggingface: 'hugging face', 'rest api': 'rest apis',
};
export const skillKey = (skill: string) => {
  const s = skill.trim().toLowerCase().replace(/\s+/g, ' ');
  return SKILL_NAMES[s] ?? s;
};

/** The short forms people type for a skill, so that searching for "ML" finds "Machine learning". */
export const shortNamesFor = (skill: string) => Object.entries(SKILL_NAMES).filter(([, full]) => full === skill.toLowerCase()).map(([short]) => short);

/** Older or other spellings, keyed by the name this app stores. */
export const CITY_ALIASES: Record<string, string> = {
  Bengaluru: 'Bangalore', Gurugram: 'Gurgaon', Mumbai: 'Bombay', Chennai: 'Madras', Kolkata: 'Calcutta', Thiruvananthapuram: 'Trivandrum', Kochi: 'Cochin',
};
export function placeKey(text: string): string {
  let out = text.trim().toLowerCase();
  for (const [name, other] of Object.entries(CITY_ALIASES)) out = out.replace(new RegExp(`\\b${other.toLowerCase()}\\b`, 'g'), name.toLowerCase());
  return out;
}

/** True when `part` appears in `text` as whole words: "us" is not inside "australia". */
export function containsPlace(text: string, part: string): boolean {
  const escaped = placeKey(part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, 'u').test(placeKey(text));
}
