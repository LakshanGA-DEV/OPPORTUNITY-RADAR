'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { hardNavigate } from './api';
import { Button } from './button';

const TEXT: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match an account.', USER_ALREADY_EXISTS: 'An account already uses that email. Sign in instead.', USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account already uses that email. Sign in instead.',
  PASSWORD_TOO_SHORT: 'Use at least 10 characters for your password.', INVALID_EMAIL: 'Enter a full email address, like name@example.com.',
};

export function AuthForm({ mode, next }: { mode: 'sign-in' | 'sign-up'; next: string }) {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const creating = mode === 'sign-up';
  return (
    <form className="panel mt-6 grid max-w-md gap-5 !p-7" method="post" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      start(async () => {
        setError('');
        try {
          const response = await fetch(`/api/auth/${mode}/email`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: data.get('email'), password: data.get('password'), ...(creating ? { name: data.get('name') } : {}) }) });
          if (response.ok) { hardNavigate(next); return; }
          const body = (await response.json().catch(() => ({}))) as { code?: string };
          setError(response.status === 429 ? 'Too many attempts. Wait a minute and try again.' : (TEXT[body.code ?? ''] ?? 'That did not work. Check your details and try again.'));
        } catch { setError('Could not reach the server. Check your connection and try again.'); }
      });
    }}>
      {creating && <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" className="input" autoComplete="name" required maxLength={80} /></div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" className="input" autoComplete="email" required /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" className="input" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 10 : undefined} maxLength={128} aria-describedby={creating ? 'pw' : undefined} />{creating && <span id="pw" className="hint">At least 10 characters. There is no reset email yet, so keep it somewhere safe.</span>}</div>
      <p role="alert" className="error empty:hidden">{error}</p>
      <Button className="btn btn-primary" disabled={pending}>{pending ? 'One moment…' : creating ? 'Create account' : 'Sign in'}</Button>
      <p className="text-muted">{creating ? 'Already have an account?' : 'New here?'} <Link className="link" href={`/${creating ? 'sign-in' : 'sign-up'}?next=${encodeURIComponent(next)}`}>{creating ? 'Sign in' : 'Create an account'}</Link></p>
    </form>
  );
}
