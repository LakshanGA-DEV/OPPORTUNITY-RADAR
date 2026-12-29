/** Turns what a student typed into a text search plus the facts some words really stand for. */

export type Understood = { text: string; mode: 'remote' | 'hybrid' | null; paid: boolean; skills: string[]; read: { word: string; as: string }[] };

/** Short forms students use, written out as listings spell them. */
const SHORT_FORMS: Record<string, string> = { gsoc: 'google summer of code', swe: 'software engineer', sde: 'software engineer', sre: 'site reliability engineer', pm: 'product manager', mlh: 'major league hacking', cp: 'coding contest' };
/** The text search drops punctuation, so these would all become the letter "c". */
const SYMBOL_SKILLS: Record<string, string> = { 'c++': 'C++', cpp: 'C++', 'c#': 'C#', csharp: 'C#' };

export function understand(q: string): Understood {
  const out: Understood = { text: '', mode: null, paid: false, skills: [], read: [] };
  const words = q.match(/"[^"]*"|\S+/g) ?? [];
  const kept: string[] = [];
  words.forEach((word, i) => {
    const w = word.toLowerCase().replace(/[,;.]+$/, '');
    const next = words[i + 1]?.toLowerCase() ?? '';
    // Words in quotes are always searched for exactly as typed.
    if ((w === 'remote' && !next.startsWith('sens')) || (w === 'hybrid' && !/^(cloud|vehicle|electric)/.test(next))) {
      out.mode = w;
      out.read.push({ word: w, as: w === 'remote' ? 'Remote' : 'Hybrid' });
    } else if (w === 'paid') {
      out.paid = true;
      out.read.push({ word: w, as: 'Pays or gives a stipend' });
    } else if (SYMBOL_SKILLS[w]) {
      out.skills.push(SYMBOL_SKILLS[w]);
      out.read.push({ word: w, as: `mentions ${SYMBOL_SKILLS[w]}` });
    } else if (SHORT_FORMS[w]) {
      kept.push(SHORT_FORMS[w]);
      out.read.push({ word: w, as: SHORT_FORMS[w] });
    } else kept.push(word);
  });
  out.text = kept.join(' ');
  return out;
}
