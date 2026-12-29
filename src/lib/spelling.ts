/** Edits between two words, counting a swap of neighbouring letters as one. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * The known word a typo most likely meant, or null. Short words are left alone, because one changed
 * letter in them is usually a different word. Pass the most common words first: they win a tie.
 */
export function closestWord(word: string, known: readonly string[]): string | null {
  const w = word.toLowerCase();
  if (w.length < 5 || known.includes(w)) return null;
  const allowed = w.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestDistance = allowed + 1;
  for (const k of known) {
    if (k.length < 4 || Math.abs(k.length - w.length) > allowed) continue;
    const n = distance(w, k);
    if (n < bestDistance) { best = k; bestDistance = n; }
  }
  return best;
}
