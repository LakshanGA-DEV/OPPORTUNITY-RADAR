'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { api, messageOf } from './api';
import { Button } from './button';

/** Keeps or removes the search on screen. `savedId` is set when this exact search is already kept. */
export function SaveSearch({ query, savedId, signedIn }: { query: string; savedId: string | null; signedIn: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  const toggle = () => {
    if (!signedIn) return router.push(`/sign-in?next=${encodeURIComponent(`${path}?${params}`)}`);
    start(async () => {
      try {
        if (savedId) await api(`/api/searches/${savedId}`, 'DELETE');
        else await api('/api/searches', 'POST', { query });
        setMessage({ text: savedId ? 'Search removed.' : 'Search saved. Discover shows when it finds something new.', bad: false });
        router.refresh();
      } catch (e) { setMessage({ text: messageOf(e), bad: true }); }
    });
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="button" className="btn btn-small" aria-pressed={!!savedId} disabled={pending} onClick={toggle}>{savedId ? 'Search saved' : 'Save this search'}</Button>
      <span role="status" className={`text-sm ${message.bad ? 'error' : 'text-muted'}`}>{message.text}</span>
    </div>
  );
}

/** Records that new results were seen. A click on the link alone would miss people who come by bookmark. */
export function MarkSeen({ id }: { id: string }) {
  useEffect(() => { api(`/api/searches/${id}/seen`, 'POST', {}).catch(() => { /* They stay marked as new, which is safe. */ }); }, [id]);
  return null;
}

export function RemoveSearch({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <>
      <Button type="button" className="btn btn-small btn-quiet" disabled={pending} aria-label={`Remove saved search: ${name}`} onClick={() => start(async () => { try { await api(`/api/searches/${id}`, 'DELETE'); router.refresh(); } catch (e) { setError(messageOf(e)); } })}>Remove</Button>
      <span role="status" className="error text-sm">{error}</span>
    </>
  );
}
