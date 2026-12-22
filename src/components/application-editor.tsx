'use client';

import { useRouter } from 'next/navigation';
import { useOptimistic, useState, useTransition } from 'react';
import { api, hardNavigate, messageOf } from './api';
import { Button, useReady } from './button';

type Item = { id: string; label: string; done: boolean };

export function ApplicationForm({ id, initial }: { id: string; initial: { appliedOn: string | null; nextAction: string | null; nextActionOn: string | null; notes: string | null } }) {
  const router = useRouter();
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      const text = (k: string) => (d.get(k) as string).trim() || null;
      start(async () => {
        try {
          await api(`/api/applications/${id}`, 'PATCH', { appliedOn: text('appliedOn'), nextAction: text('nextAction'), nextActionOn: text('nextActionOn'), notes: text('notes') });
          setMessage({ text: 'Changes saved.', bad: false });
          router.refresh();
        } catch (x) { setMessage({ text: messageOf(x), bad: true }); }
      });
    }}>
      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <div className="field"><label htmlFor="nextAction">Next step</label><input id="nextAction" name="nextAction" className="input" maxLength={300} defaultValue={initial.nextAction ?? ''} placeholder="Ask Prof. Rao for a reference" /></div>
        <div className="field"><label htmlFor="nextActionOn">Do it by</label><input id="nextActionOn" name="nextActionOn" type="date" className="input" defaultValue={initial.nextActionOn ?? ''} /></div>
      </div>
      <div className="field max-w-52"><label htmlFor="appliedOn">Date you applied</label><input id="appliedOn" name="appliedOn" type="date" className="input" defaultValue={initial.appliedOn ?? ''} /></div>
      <div className="field"><label htmlFor="notes">Notes</label><textarea id="notes" name="notes" className="input" maxLength={5000} defaultValue={initial.notes ?? ''} aria-describedby="notes-hint" /><span id="notes-hint" className="hint">Only you can see these.</span></div>
      <div className="flex flex-wrap items-center gap-4"><Button className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</Button><p role="status" className={message.bad ? 'error' : 'text-muted'}>{message.text}</p></div>
    </form>
  );
}

export function Checklist({ applicationId, items }: { applicationId: string; items: Item[] }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const ready = useReady();
  // Ticks show at once and fall back to the stored state if saving fails.
  const [shown, tick] = useOptimistic(items, (all, change: { id: string; done: boolean }) => all.map((i) => (i.id === change.id ? { ...i, done: change.done } : i)));
  const run = (work: () => Promise<unknown>, change?: { id: string; done: boolean }) => start(async () => { setError(''); if (change) tick(change); try { await work(); router.refresh(); } catch (e) { setError(messageOf(e)); } });
  return (
    <div>
      {items.length === 0 && <p className="text-muted">No documents listed yet.</p>}
      <ul>{shown.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-3 border-t border-line py-1.5">
          <label className="check flex-1"><input type="checkbox" disabled={!ready} checked={i.done} onChange={(e) => { const done = e.target.checked; run(() => api(`/api/checklist/${i.id}`, 'PATCH', { done }), { id: i.id, done }); }} /><span className={i.done ? 'text-muted line-through' : ''}>{i.label}</span></label>
          <Button type="button" className="btn btn-small btn-quiet" disabled={pending} aria-label={`Remove ${i.label}`} onClick={() => run(() => api(`/api/checklist/${i.id}`, 'DELETE'))}>Remove</Button>
        </li>
      ))}</ul>
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const label = (new FormData(form).get('label') as string).trim(); if (label) run(async () => { await api(`/api/applications/${applicationId}/checklist`, 'POST', { label }); form.reset(); }); }}>
        <div className="field min-w-0 flex-1 basis-48"><label htmlFor="label">Add a document</label><input id="label" name="label" className="input" maxLength={120} required /></div>
        <Button className="btn" disabled={pending}>Add</Button>
      </form>
      <p role="alert" className="error">{error}</p>
    </div>
  );
}

export function DeleteApplication({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (!asking) return <Button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>Delete from tracker</Button>;
  return (
    <div role="group" aria-label="Confirm deletion" className="grid gap-3">
      <p>Delete this application with its notes, documents and history? This cannot be undone.</p>
      <div className="flex gap-3">
        <Button type="button" className="btn btn-danger" disabled={pending} onClick={() => start(async () => { try { await api(`/api/applications/${id}`, 'DELETE'); hardNavigate('/tracker'); } catch (e) { setError(messageOf(e)); } })}>{pending ? 'Deleting…' : 'Delete'}</Button>
        <Button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>Keep it</Button>
      </div>
      <p role="alert" className="error">{error}</p>
    </div>
  );
}
