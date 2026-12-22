'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import type { ProfileRequest } from '@/contracts';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, COUNTRIES, EDUCATION_LEVELS, SUBCATEGORIES } from '@/lib/taxonomy';
import { api, hardNavigate, messageOf } from './api';
import { Button } from './button';

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const Group = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => <fieldset className="grid gap-5 border-t border-line pt-7"><legend className="float-left w-full font-display text-xl font-semibold">{title}</legend>{hint && <p className="clear-both -mt-3 text-muted">{hint}</p>}<div className="clear-both grid gap-5">{children}</div></fieldset>;

export function ProfileForm({ initial, timezones }: { initial: ProfileRequest; timezones: string[] }) {
  const router = useRouter();
  const [message, setMessage] = useState({ text: '', bad: false });
  const [pending, start] = useTransition();
  const p = initial;
  return (
    <form className="grid max-w-3xl gap-10" onSubmit={(e) => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      const text = (k: string) => (d.get(k) as string).trim() || null;
      const number = (k: string) => (text(k) ? Number(text(k)) : null);
      const body: ProfileRequest = {
        name: text('name') ?? '', country: text('country'), region: text('region'), city: text('city'), university: text('university'), course: text('course'), educationLevel: text('educationLevel') as ProfileRequest['educationLevel'],
        graduationYear: number('graduationYear'), programYears: number('programYears'), isAdult: text('isAdult') === null ? null : text('isAdult') === 'yes', skills: list(text('skills') ?? ''), preferredLocations: list(text('preferredLocations') ?? ''),
        interests: d.getAll('interests') as ProfileRequest['interests'], preferredCategories: d.getAll('preferredCategories') as ProfileRequest['preferredCategories'], remotePreference: text('remotePreference') as ProfileRequest['remotePreference'], timezone: text('timezone')!,
        remindersEnabled: d.get('remindersEnabled') === 'on', reminderHours: d.getAll('reminderHours').map(Number),
      };
      start(async () => {
        try { await api('/api/profile', 'PUT', body); setMessage({ text: 'Profile saved. Your matches are updated.', bad: false }); router.refresh(); } catch (x) { setMessage({ text: messageOf(x), bad: true }); }
      });
    }}>
      <Group title="You" hint="Everything except your name is optional. What you leave out is treated as unknown, never guessed.">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" className="input" required maxLength={80} autoComplete="name" defaultValue={p.name} /></div>
          <div className="field"><label htmlFor="isAdult">Are you 18 or older?</label><select id="isAdult" name="isAdult" className="input" defaultValue={p.isAdult === null ? '' : p.isAdult ? 'yes' : 'no'}><option value="">Prefer not to say</option><option value="yes">Yes</option><option value="no">No</option></select></div>
          <div className="field"><label htmlFor="country">Country you live in</label><select id="country" name="country" className="input" defaultValue={p.country ?? ''}><option value="">Not set</option>{Object.entries(COUNTRIES).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="field"><label htmlFor="region">State</label><input id="region" name="region" className="input" maxLength={80} defaultValue={p.region ?? ''} /></div>
          <div className="field"><label htmlFor="city">City</label><input id="city" name="city" className="input" maxLength={80} defaultValue={p.city ?? ''} /></div>
          <div className="field"><label htmlFor="timezone">Timezone</label><select id="timezone" name="timezone" className="input" defaultValue={p.timezone}>{timezones.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}</select></div>
        </div>
      </Group>
      <Group title="Studies" hint="Used to check published requirements such as “three completed years of study”.">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field"><label htmlFor="university">College or university</label><input id="university" name="university" className="input" maxLength={160} defaultValue={p.university ?? ''} /></div>
          <div className="field"><label htmlFor="course">Course</label><input id="course" name="course" className="input" maxLength={120} defaultValue={p.course ?? ''} placeholder="B.Tech AI and Machine Learning" /></div>
          <div className="field"><label htmlFor="educationLevel">Level</label><select id="educationLevel" name="educationLevel" className="input" defaultValue={p.educationLevel ?? ''}><option value="">Not set</option>{Object.entries(EDUCATION_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="field"><label htmlFor="programYears">Course length in years</label><input id="programYears" name="programYears" type="number" min={1} max={8} className="input" defaultValue={p.programYears ?? ''} /></div>
          <div className="field"><label htmlFor="graduationYear">Year you will graduate</label><input id="graduationYear" name="graduationYear" type="number" min={2000} max={2045} className="input" defaultValue={p.graduationYear ?? ''} /></div>
        </div>
      </Group>
      <Group title="Skills and interests">
        <div className="field"><label htmlFor="skills">Skills</label><input id="skills" name="skills" className="input" defaultValue={p.skills.join(', ')} aria-describedby="skills-hint" /><span id="skills-hint" className="hint">Separate with commas, for example Python, Machine learning, SQL.</span></div>
        <fieldset><legend className="font-semibold">Fields you want to work in</legend><div className="mt-1 grid sm:grid-cols-2">{Object.entries(SUBCATEGORIES).filter(([k]) => k !== 'other').map(([k, v]) => <label key={k} className="check"><input type="checkbox" name="interests" value={k} defaultChecked={(p.interests as string[]).includes(k)} />{v}</label>)}</div></fieldset>
        <fieldset><legend className="font-semibold">Types of opportunity</legend><div className="mt-1 grid sm:grid-cols-2">{CATEGORY_SLUGS.map((k) => <label key={k} className="check"><input type="checkbox" name="preferredCategories" value={k} defaultChecked={p.preferredCategories.includes(k)} />{CATEGORY_DEFAULTS[k].plural}</label>)}</div></fieldset>
      </Group>
      <Group title="Places and reminders">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field"><label htmlFor="preferredLocations">Preferred cities or states</label><input id="preferredLocations" name="preferredLocations" className="input" defaultValue={p.preferredLocations.join(', ')} placeholder="Chennai, Bengaluru" /></div>
          <div className="field"><label htmlFor="remotePreference">Remote work</label><select id="remotePreference" name="remotePreference" className="input" defaultValue={p.remotePreference}><option value="any">No preference</option><option value="prefer_remote">Prefer remote</option><option value="remote_only">Remote only</option><option value="prefer_onsite">Prefer in person</option></select></div>
        </div>
        <label className="check"><input type="checkbox" name="remindersEnabled" defaultChecked={p.remindersEnabled} /><span>Show deadline reminders in the app<span className="hint block">Turning this off cancels reminders you have already set.</span></span></label>
        <fieldset><legend className="font-semibold">Suggest these reminder times</legend>{[[336, '14 days before'], [168, '7 days before'], [72, '3 days before'], [24, '1 day before']].map(([h, l]) => <label key={h} className="check"><input type="checkbox" name="reminderHours" value={h} defaultChecked={p.reminderHours.includes(h as number)} />{l}</label>)}</fieldset>
      </Group>
      <div className="flex flex-wrap items-center gap-4"><Button className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save profile'}</Button><p role="status" className={message.bad ? 'error' : 'text-muted'}>{message.text}</p></div>
    </form>
  );
}

export function AccountControls() {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const post = (path: string, body: object) => fetch(`/api/auth/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return (
    <div className="grid max-w-xl gap-5">
      <div className="flex flex-wrap gap-3"><Button type="button" className="btn" onClick={async () => { await post('sign-out', {}); hardNavigate('/'); }}>Sign out</Button><a className="btn" href="/api/account/export" download>Download my data</a>{!asking && <Button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>Delete account</Button>}</div>
      {asking && (
        <form className="panel grid gap-4" onSubmit={(e) => { e.preventDefault(); const password = new FormData(e.currentTarget).get('password'); start(async () => { const r = await post('delete-user', { password }); if (r.ok) hardNavigate('/'); else setError(r.status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'That password is not correct.'); }); }}>
          <p>This permanently deletes your profile, saved listings, applications, notes and reminders.</p>
          <div className="field"><label htmlFor="del-pw">Enter your password to confirm</label><input id="del-pw" name="password" type="password" autoComplete="current-password" required className="input" /></div>
          <p role="alert" className="error empty:hidden">{error}</p>
          <div className="flex gap-3"><Button className="btn btn-danger" disabled={pending}>{pending ? 'Deleting…' : 'Delete my account'}</Button><Button type="button" className="btn" onClick={() => setAsking(false)}>Keep my account</Button></div>
        </form>
      )}
    </div>
  );
}
