/** Turns published HTML into plain text, and finds the sentences that state requirements. */

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', bull: '•', middot: '·', eacute: 'é', euro: '€', pound: '£', rupee: '₹', trade: '™', reg: '®', copy: '©', zwj: '', zwnj: '',
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1]?.toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

/** The result is only ever rendered as text, never as HTML. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = decodeEntities(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<li\b[^>]*>/gi, '\n• ')
      .replace(/<(br|hr)\b[^>]*>/gi, '\n')
      .replace(/<h[1-6]\b[^>]*>/gi, '\n\n')
      .replace(/<\/?(p|div|ul|ol|h[1-6]|section|tr|table|blockquote)\b[^>]*>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  );
  const clean = text
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/•\s*\n+\s*/g, '• ')
    .replace(/\n{2,}(?=•)/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return clean || null;
}

/** Splits into bullets and sentences without breaking on "B.Tech" or "e.g.". */
export function sentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/^•\s*/, '').split(/(?<=[a-z0-9)’'"][.!?:])\s+(?=[A-Z])|(?<=[a-z][.!?])(?=[A-Z][a-z]|#LI)/))
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

export const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(' ', max - 1)).trimEnd()}…`);
