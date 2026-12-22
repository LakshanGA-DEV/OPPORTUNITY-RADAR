'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, PARTICIPATION_MODES } from '@/lib/taxonomy';
import { api, messageOf } from './api';
import { Button, useReady } from './button';

type Action = { label: string; body: object; tone?: 'primary' | 'danger'; /** Ask for a short note under this name. */ ask?: string; done: string };

/** A row of buttons that call one admin endpoint, with an optional note for actions that need a reason. */
export function AdminActions({ path, actions, name }: { path: string; actions: Action[]; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<Action | null>(null);
  const [message, setMessage] = useState({ text: '', bad: false });
  const send = (a: Action, note?: string) => start(async () => {
    try {
      const result = await api<{ status?: string; error?: string | null }>(path, 'POST', note === undefined ? a.body : { ...a.body, note });
      setMessage(result.status === 'failed' ? { text: `The sync failed: ${result.error}`, bad: true } : { text: a.done, bad: false });
      setAsking(null);
      router.refresh();
    } catch (e) { setMessage({ text: messageOf(e), bad: true }); }
  });
  return (
    <div>
      {asking ? (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); send(asking, String(new FormData(e.currentTarget).get('note') ?? '')); }}>
          <label className="field"><span className="label">{asking.ask}</span><input name="note" className="input" maxLength={500} autoFocus /></label>
          <div className="flex gap-2"><Button className={`btn btn-small ${asking.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} disabled={pending}>{asking.label}</Button><Button type="button" className="btn btn-small" onClick={() => setAsking(null)}>Cancel</Button></div>
        </form>
      ) : <div className="flex flex-wrap gap-2">{actions.map((a) => <Button key={a.label} type="button" disabled={pending} aria-label={`${a.label}: ${name}`} className={`btn btn-small ${a.tone === 'primary' ? 'btn-primary' : a.tone === 'danger' ? 'btn-danger' : ''}`} onClick={() => (a.ask ? setAsking(a) : send(a))}>{a.label}</Button>)}</div>}
      <p role="status" className={`mt-1 text-sm ${message.bad ? 'error' : 'text-muted'}`}>{pending ? 'Working…' : message.text}</p>
    </div>
  );
}

export type EditableListing = { id: string; title: string; organization: string; category: string; officialUrl: string; applicationUrl: string | null; locationText: string | null; participationMode: string; eligibilityNotes: string | null; feeStatus: string; feeDetails: string | null; compensationType: string; compensationDetails: string | null; deadlineKind: string; deadlineOn: string | null; deadlineTime: string; deadlineTimezone: string };

/** `version` changes when the stored listing does. Fields then restart from the stored values, so old ones are never saved over a newer sync. */
export function ListingEditor({ l, version }: { l: EditableListing; version: string }) {
  const router = useRouter();
  const ready = useReady();
  const [kind, setKind] = useState(l.deadlineKind);
  const [shown, setShown] = useState(version);
  if (shown !== version) { setShown(version); setKind(l.deadlineKind); }
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  const input = (name: keyof EditableListing, label: string, type = 'text') => <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} className="input" defaultValue={(l[name] as string | null) ?? ''} /></div>;
  const select = (name: keyof EditableListing, label: string, options: [string, string][]) => <div className="field"><label htmlFor={name}>{label}</label><select id={name} name={name} className="input" defaultValue={l[name] as string}>{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>;
  return (
    <form className="grid max-w-3xl gap-5" onSubmit={(e) => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      const fields: Record<string, unknown> = {};
      // Only changed fields are sent, because every edited field stops following its source.
      for (const k of ['title', 'organization', 'category', 'officialUrl', 'applicationUrl', 'locationText', 'participationMode', 'eligibilityNotes', 'feeStatus', 'feeDetails', 'compensationType', 'compensationDetails'] as const) {
        const v = String(d.get(k) ?? '').trim();
        if (v !== (l[k] ?? '')) fields[k] = v || null;
      }
      const date = d.get('deadlineOn'), time = d.get('deadlineTime'), timezone = d.get('deadlineTimezone');
      if (kind !== l.deadlineKind || (kind === 'date_only' && date !== l.deadlineOn) || (kind === 'exact' && (date !== l.deadlineOn || time !== l.deadlineTime || timezone !== l.deadlineTimezone))) fields.deadline = kind === 'exact' ? { kind, date, time, timezone } : kind === 'date_only' ? { kind, date } : { kind };
      if (!Object.keys(fields).length) return setMessage({ text: 'Nothing changed.', bad: false });
      start(async () => { try { await api(`/api/admin/listings/${l.id}`, 'POST', { action: 'edit', fields }); setMessage({ text: 'Saved. Edited fields no longer follow the source.', bad: false }); router.refresh(); } catch (x) { setMessage({ text: messageOf(x), bad: true }); } });
    }}>
      <div key={version} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">{input('title', 'Title')}{input('organization', 'Organization')}{select('category', 'Type', CATEGORY_SLUGS.map((c) => [c, CATEGORY_DEFAULTS[c].name]))}{select('participationMode', 'How to take part', Object.entries(PARTICIPATION_MODES))}{input('officialUrl', 'Official page', 'url')}{input('applicationUrl', 'Application page', 'url')}{input('locationText', 'Location')}{select('feeStatus', 'Fee', [['not_specified', 'Not specified'], ['free', 'Free'], ['paid', 'Has a fee']])}{input('feeDetails', 'Fee details')}{select('compensationType', 'Pay', [['not_disclosed', 'Not disclosed'], ['paid', 'Paid'], ['unpaid', 'Unpaid'], ['not_applicable', 'Does not apply']])}{input('compensationDetails', 'Pay details')}</div>
      <div className="field"><label htmlFor="eligibilityNotes">Eligibility in the organizer’s terms</label><textarea id="eligibilityNotes" name="eligibilityNotes" className="input" defaultValue={l.eligibilityNotes ?? ''} maxLength={2000} /></div>
      <fieldset className="grid gap-4 sm:grid-cols-4"><legend className="mb-2 font-semibold">Deadline</legend>
        <div className="field"><label htmlFor="kind">What is published</label><select id="kind" className="input" disabled={!ready} value={kind} onChange={(e) => setKind(e.target.value)}><option value="not_confirmed">Nothing confirmed</option><option value="date_only">A date only</option><option value="exact">A date and time</option><option value="rolling">Open all year</option></select></div>
        {(kind === 'date_only' || kind === 'exact') && <div className="field"><label htmlFor="deadlineOn">Date</label><input id="deadlineOn" name="deadlineOn" type="date" className="input" required defaultValue={l.deadlineOn ?? ''} /></div>}
        {kind === 'exact' && <><div className="field"><label htmlFor="deadlineTime">Time</label><input id="deadlineTime" name="deadlineTime" type="time" className="input" required defaultValue={l.deadlineTime} /></div><div className="field"><label htmlFor="deadlineTimezone">Organizer’s timezone</label><input id="deadlineTimezone" name="deadlineTimezone" className="input" required defaultValue={l.deadlineTimezone} /></div></>}
      </fieldset>
      </div>
      <div className="flex flex-wrap items-center gap-4"><Button className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save corrections'}</Button><p role="status" className={message.bad ? 'error' : 'text-muted'}>{message.text}</p></div>
    </form>
  );
}

export function CategoryEditor({ c }: { c: { slug: string; name: string; plural: string; description: string; visible: boolean } }) {
  const router = useRouter();
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-4 border-t border-line py-5 sm:grid-cols-[1fr_1fr_2fr]" aria-label={c.plural} onSubmit={(e) => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      start(async () => { try { await api(`/api/admin/categories/${c.slug}`, 'PUT', { name: d.get('name'), plural: d.get('plural'), description: d.get('description'), visible: d.get('visible') === 'on' }); setMessage({ text: 'Saved.', bad: false }); router.refresh(); } catch (x) { setMessage({ text: messageOf(x), bad: true }); } });
    }}>
      <label className="field"><span className="label">Name</span><input name="name" className="input" defaultValue={c.name} /></label><label className="field"><span className="label">Plural</span><input name="plural" className="input" defaultValue={c.plural} /></label><label className="field"><span className="label">Description</span><input name="description" className="input" defaultValue={c.description} /></label>
      <div className="col-span-full flex flex-wrap items-center gap-5"><label className="check"><input type="checkbox" name="visible" defaultChecked={c.visible} />Show on the homepage</label><Button className="btn btn-small" disabled={pending}>Save</Button><p role="status" className={message.bad ? 'error' : 'text-muted'}>{message.text}</p></div>
    </form>
  );
}
