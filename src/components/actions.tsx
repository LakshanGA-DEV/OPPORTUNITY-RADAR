'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/taxonomy';
import { api, messageOf } from './api';
import { Button, useReady } from './button';

const signIn = (path: string) => `/sign-in?next=${encodeURIComponent(path)}`;

export function SaveButton({ opportunityId, title, saved: initial, signedIn, compact }: { opportunityId: string; title: string; saved: boolean; signedIn: boolean; compact?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();
  const toggle = () => {
    if (!signedIn) return router.push(signIn(path));
    start(async () => {
      setError('');
      try {
        await api('/api/saved', 'POST', { opportunityId, saved: !saved });
        setSaved(!saved);
        router.refresh();
      } catch (e) { setError(messageOf(e)); }
    });
  };
  return (
    <div className={compact ? 'text-right' : ''}>
      <Button type="button" className={`btn ${compact ? 'btn-small btn-quiet !px-2' : 'w-full'}`} aria-pressed={saved} onClick={toggle} disabled={pending} aria-label={`${saved ? 'Remove from saved' : 'Save'}: ${title}`}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.500h10v15l-5-4-5 4z" fill={saved ? 'var(--signal)' : 'none'} stroke={saved ? 'var(--signal)' : 'currentColor'} strokeWidth="1.700" strokeLinejoin="round" /></svg>
        <span className={compact ? 'max-sm:sr-only' : ''}>{saved ? 'Saved' : 'Save'}</span>
      </Button>
      <span role="status" className="error block text-sm">{error}</span>
    </div>
  );
}

export function TrackButton({ opportunityId, applicationId, signedIn }: { opportunityId: string; applicationId: string | null; signedIn: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  if (applicationId) return <a className="btn w-full" href={`/tracker/${applicationId}`}>Open in tracker</a>;
  return (
    <div>
      <Button type="button" className="btn w-full" disabled={pending} onClick={() => {
        if (!signedIn) return router.push(signIn(path));
        start(async () => {
          try {
            const { id } = await api<{ id: string }>('/api/applications', 'POST', { opportunityId });
            router.push(`/tracker/${id}`);
          } catch (e) { setError(messageOf(e)); }
        });
      }}>{pending ? 'Adding…' : 'Track application'}</Button>
      <span role="status" className="error block text-sm">{error}</span>
    </div>
  );
}

/** On the tracker list a new stage moves the row, which builds this control again somewhere else on the page. */
let justMoved: { id: string; text: string } | null = null;

export function StatusSelect({ applicationId, status, label, moves }: { applicationId: string; status: ApplicationStatus; label: string; moves?: boolean }) {
  const select = useRef<HTMLSelectElement>(null);
  const router = useRouter();
  const ready = useReady();
  const [value, setValue] = useState(status);
  const [message, setMessage] = useState(() => ({ text: moves && justMoved?.id === applicationId ? justMoved.text : '', bad: false }));
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!moves || justMoved?.id !== applicationId) return;
    justMoved = null;
    select.current?.focus();
  }, [moves, applicationId]);
  return (
    <div>
      <select ref={select} className="input" aria-label={label} value={value} disabled={!ready} aria-disabled={pending || undefined} onChange={(e) => {
        if (pending) return;
        const next = e.target.value as ApplicationStatus;
        const before = value;
        setValue(next);
        start(async () => {
          try {
            await api(`/api/applications/${applicationId}`, 'PATCH', { status: next });
            const text = `Moved to ${APPLICATION_STATUSES[next]}.`;
            setMessage({ text, bad: false });
            if (moves) justMoved = { id: applicationId, text };
            router.refresh();
          } catch (error) { setValue(before); setMessage({ text: messageOf(error), bad: true }); }
        });
      }}>{Object.entries(APPLICATION_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <span role="status" className={`block text-sm ${message.bad ? 'error' : 'text-muted'}`}>{message.text}</span>
    </div>
  );
}

export function ReminderPicker({ opportunityId, active, choices, formatted }: { opportunityId: string; active: number[]; choices: { hours: number; label: string }[]; formatted: Record<number, string> }) {
  const router = useRouter();
  const ready = useReady();
  const [chosen, setChosen] = useState<number[]>(active);
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  return (
    <fieldset>
      <legend className="font-semibold">Remind me</legend>
      {choices.map((c) => (
        <label key={c.hours} className="check">
          <input type="checkbox" disabled={!ready} checked={chosen.includes(c.hours)} onChange={(e) => setChosen(e.target.checked ? [...chosen, c.hours] : chosen.filter((h) => h !== c.hours))} />
          <span>{c.label}{formatted[c.hours] && <span className="hint block">{formatted[c.hours]}</span>}</span>
        </label>
      ))}
      <Button type="button" className="btn btn-small mt-2" disabled={pending} onClick={() => start(async () => {
        try {
          const { scheduled } = await api<{ scheduled: unknown[] }>('/api/reminders', 'PUT', { opportunityId, hours: chosen });
          setMessage({ text: scheduled.length ? `${scheduled.length} reminder${scheduled.length === 1 ? '' : 's'} set. They appear in this app.` : 'Reminders removed.', bad: false });
          router.refresh();
        } catch (e) { setMessage({ text: messageOf(e), bad: true }); }
      })}>{pending ? 'Saving…' : 'Save reminders'}</Button>
      <p role="status" className={`mt-1 text-sm ${message.bad ? 'error' : 'text-muted'}`}>{message.text}</p>
    </fieldset>
  );
}

export function DismissReminder({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return (
    <>
      <Button type="button" className="btn btn-small" disabled={pending} aria-label={`Dismiss reminder: ${title}`} onClick={() => start(async () => { try { await api(`/api/reminders/${id}/dismiss`, 'POST', {}); router.refresh(); } catch (e) { setError(messageOf(e)); } })}>Dismiss</Button>
      <span role="status" className="error text-sm">{error}</span>
    </>
  );
}

export function ShareButton({ title }: { title: string }) {
  const [message, setMessage] = useState('');
  return (
    <div>
      <Button type="button" className="btn w-full" onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) await navigator.share({ title, url });
          else { await navigator.clipboard.writeText(url); setMessage('Link copied.'); }
        } catch (e) { if ((e as Error).name !== 'AbortError') setMessage('Copy the address from your browser to share this page.'); }
      }}>Share</Button>
      <span role="status" className="block text-sm text-muted">{message}</span>
    </div>
  );
}

/** Only rendered when the organizer published an exact closing time. */
export function Countdown({ at }: { at: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  if (now === null) return <p className="text-muted">Working out the time left…</p>;
  const left = Math.max(0, Math.floor((new Date(at).getTime() - now) / 1000));
  if (left === 0) return <p className="error">The deadline has passed.</p>;
  const parts = [[Math.floor(left / 86400), 'days'], [Math.floor(left / 3600) % 24, 'hours'], [Math.floor(left / 60) % 60, 'min'], [left % 60, 'sec']] as const;
  return <p role="timer" aria-label={`${parts[0][0]} days, ${parts[1][0]} hours and ${parts[2][0]} minutes left`} className="flex gap-4 font-display tabular-nums">{parts.map(([n, u]) => <span key={u} aria-hidden="true"><strong className="block text-2xl leading-tight">{n}</strong><span className="font-sans text-sm text-muted">{u}</span></span>)}</p>;
}

export function ReportForm({ opportunityId, reasons }: { opportunityId: string; reasons: Record<string, string> }) {
  const id = useId();
  const [state, setState] = useState<'idle' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (state === 'sent') return <p role="status">Thank you. A reviewer will check this listing.</p>;
  return (
    <form className="mt-3 grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      start(async () => {
        try { await api('/api/reports', 'POST', { opportunityId, reason: data.get('reason'), details: data.get('details') }); setState('sent'); } catch (x) { setError(messageOf(x)); }
      });
    }}>
      <div className="field"><label htmlFor={`${id}r`}>What is wrong?</label><select id={`${id}r`} name="reason" className="input">{Object.entries(reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label htmlFor={`${id}d`}>Details (optional)</label><textarea id={`${id}d`} name="details" className="input" maxLength={1000} /></div>
      <Button className="btn btn-small justify-self-start" disabled={pending}>{pending ? 'Sending…' : 'Send report'}</Button>
      <p role="alert" className="error">{error}</p>
    </form>
  );
}

export function ThemeSwitch({ initial }: { initial: string }) {
  const ready = useReady();
  const [theme, setTheme] = useState(initial);
  return (
    <label className="flex items-center gap-2"><span>Theme</span>
      <select className="input !min-h-9 !w-auto !py-1" disabled={!ready} value={theme} onChange={(e) => {
        setTheme(e.target.value);
        document.documentElement.dataset.theme = e.target.value;
        document.cookie = `theme=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
      }}><option value="dark">Dark</option><option value="light">Light</option><option value="system">Match device</option></select>
    </label>
  );
}
