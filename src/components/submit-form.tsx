'use client';

import { useState, useTransition } from 'react';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS } from '@/lib/taxonomy';
import { api, messageOf } from './api';
import { Button } from './button';

export function SubmitForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (sent) return <div className="panel max-w-xl" role="status"><h2>Sent for review</h2><p className="mt-2 text-muted">A moderator will check the official page before anything is published.</p><Button type="button" className="btn mt-4" onClick={() => setSent(false)}>Suggest another</Button></div>;
  return (
    <form className="grid max-w-xl gap-5" onSubmit={(e) => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      start(async () => { setError(''); try { await api('/api/submissions', 'POST', { title: d.get('title'), organization: d.get('organization'), category: d.get('category'), officialUrl: d.get('officialUrl'), deadlineOn: d.get('deadlineOn') || null, notes: d.get('notes') }); setSent(true); } catch (x) { setError(messageOf(x)); } });
    }}>
      <div className="field"><label htmlFor="title">Name of the opportunity</label><input id="title" name="title" className="input" required minLength={4} maxLength={200} /></div>
      <div className="field"><label htmlFor="organization">Who runs it</label><input id="organization" name="organization" className="input" required maxLength={160} /></div>
      <div className="field"><label htmlFor="category">Type</label><select id="category" name="category" className="input">{CATEGORY_SLUGS.map((c) => <option key={c} value={c}>{CATEGORY_DEFAULTS[c].name}</option>)}</select></div>
      <div className="field"><label htmlFor="officialUrl">Official page</label><input id="officialUrl" name="officialUrl" type="url" className="input" required placeholder="https://" aria-describedby="url-hint" /><span id="url-hint" className="hint">The organizer’s own page, not a social post or a shortened link.</span></div>
      <div className="field max-w-52"><label htmlFor="deadlineOn">Deadline, if published</label><input id="deadlineOn" name="deadlineOn" type="date" className="input" /></div>
      <div className="field"><label htmlFor="notes">Anything the reviewer should know (optional)</label><textarea id="notes" name="notes" className="input" maxLength={1000} /></div>
      <p role="alert" className="error empty:hidden">{error}</p>
      <Button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? 'Sending…' : 'Send for review'}</Button>
    </form>
  );
}
