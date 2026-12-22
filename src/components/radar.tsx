'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type KeyboardEvent } from 'react';

export type Blip = { slug: string; title: string; organization: string; days: number; when: string; sector: number; spread: number };
const C = 300;
const R = 236;
const MAX = 90;
/** Logarithmic, so the last week before a deadline gets the most room. */
const radius = (days: number) => 26 + (R - 26) * (Math.log1p(Math.min(days, MAX)) / Math.log1p(MAX));
const at = (angle: number, r: number) => ({ x: +(C + r * Math.sin(angle)).toFixed(2), y: +(C - r * Math.cos(angle)).toFixed(2) });
const RINGS: [number, string][] = [[1, '1 day'], [7, '1 week'], [30, '1 month'], [90, '3 months']];

export function Radar({ blips, sectors }: { blips: Blip[]; sectors: string[] }) {
  const router = useRouter();
  const refs = useRef<(SVGAElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [reading, setReading] = useState<Blip | null>(null);
  const wedge = (Math.PI * 2) / sectors.length;

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (i + step + blips.length) % blips.length;
    setActive(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="scope">
      <svg viewBox="-40 -6 680 612" role="group" aria-label="Radar of upcoming deadlines. The centre is today. Use the arrow keys to move between opportunities, nearest deadline first.">
        <circle className="scope-face" cx={C} cy={C} r={R} />
        {RINGS.map(([d]) => <circle key={d} className="scope-ring" cx={C} cy={C} r={radius(d)} />)}
        {sectors.map((s, i) => { const p = at(i * wedge, R); return <line key={s} className="scope-spoke" x1={C} y1={C} x2={p.x} y2={p.y} />; })}
        <g className="sweep" aria-hidden="true"><path d={`M${C} ${C}L${C} ${C - R}A${R} ${R} 0 0 0 ${at(-0.6, R).x} ${at(-0.6, R).y}Z`} fill="var(--sweep)" /><line x1={C} y1={C} x2={C} y2={C - R} stroke="var(--signal)" strokeWidth="2.500" /></g>
        <g aria-hidden="true">
          {RINGS.map(([d, label]) => <text key={d} x={C + 6} y={C - radius(d) + 19}>{label}</text>)}
          {sectors.map((s, i) => { const p = at((i + 0.5) * wedge, R + 26); return <text key={s} className="scope-sector" x={p.x} y={p.y + 5} textAnchor={Math.abs(p.x - C) < 40 ? 'middle' : p.x > C ? 'start' : 'end'} style={Math.abs(p.x - C) < 40 ? undefined : { textAnchor: 'middle' }}>{s}</text>; })}
        </g>
        <circle cx={C} cy={C} r="5" fill="var(--ink)" aria-hidden="true" />
        {blips.map((b, i) => {
          const angle = (b.sector + 0.12 + b.spread * 0.76) * wedge;
          const p = at(angle, radius(b.days));
          const color = b.days <= 3 ? 'var(--alert)' : b.days <= 14 ? 'var(--signal)' : 'var(--clear)';
          return (
            <a key={b.slug} ref={(el) => { refs.current[i] = el as unknown as SVGAElement | null; }} className="blip" href={`/opportunities/${b.slug}`} tabIndex={i === active ? 0 : -1} style={{ '--at': angle / (Math.PI * 2) } as React.CSSProperties}
              aria-label={`${b.title}, ${b.organization}, ${b.when}`} onKeyDown={(e) => onKey(e, i)} onFocus={() => { setActive(i); setReading(b); }} onMouseEnter={() => setReading(b)}
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); router.push(`/opportunities/${b.slug}`); }}>
              <circle className="halo" cx={p.x} cy={p.y} r="16" />
              <circle className="dot" cx={p.x} cy={p.y} r="7.500" fill={color} stroke="var(--surface)" strokeWidth="2" />
            </a>
          );
        })}
      </svg>
      <p className="min-h-[3.4rem] text-center" aria-hidden="true">{reading ? <><strong>{reading.title}</strong><br /><span className="text-muted">{reading.organization}, {reading.when}</span></> : <span className="text-muted">Each dot is a real deadline or start date. Closer to the centre means less time.</span>}</p>
    </div>
  );
}
