import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusSelect } from '@/components/actions';
import { EmptyState, PageHeader } from '@/components/ui';
import { addDays, dateIn, daysUntil, formatDate } from '@/lib/dates';
import { APPLICATION_STATUSES, rollingLabel, TERMINAL_APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/taxonomy';
import { requireViewer } from '@/server/session';
import { listApplications } from '@/server/student';
import { viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Application tracker' };

export default async function Tracker() {
  const viewer = await requireViewer('/tracker');
  const [{ timezone, now }, rows] = await Promise.all([viewContext(), listApplications(viewer.id)]);
  const groups = (Object.keys(APPLICATION_STATUSES) as ApplicationStatus[]).map((s) => ({ s, items: rows.filter((r) => r.application.status === s) }));
  // What cannot wait: a deadline within a week before applying, or a next step that is due.
  const soon = addDays(dateIn(now, timezone), 2);
  const urgent = rows.flatMap(({ application: a, listing: l }) => {
    if (TERMINAL_APPLICATION_STATUSES.includes(a.status as ApplicationStatus)) return [];
    const days = daysUntil(l, now, timezone);
    const open = l.availability !== 'closed' && l.availability !== 'expired';
    const why = [
      open && ['interested', 'preparing'].includes(a.status) && days !== null && days >= 0 && days <= 7 && (days === 0 ? 'The deadline is today' : `The deadline is in ${days} day${days === 1 ? '' : 's'}`),
      a.nextAction && a.nextActionOn && a.nextActionOn <= soon && `${a.nextAction}, due ${formatDate(a.nextActionOn)}`,
    ].filter(Boolean) as string[];
    return why.length ? [{ id: a.id, title: l.title, why: why.join('. ') }] : [];
  });
  return (
    <>
      <PageHeader title="Application tracker" actions={rows.length > 0 && <><a className="btn" href="/api/applications/export" download>Download spreadsheet (.csv)</a><Link className="btn" href="/opportunities">Find more</Link></>}>Where each application stands and what to do next.</PageHeader>
      {rows.length === 0 ? <EmptyState title="No applications yet" href="/opportunities" action="Browse opportunities"><p>Open a listing and choose Track application. You can add notes, documents and reminders to each one.</p></EmptyState> : (
        <>
          {urgent.length > 0 && (
            <section className="panel mb-10 !border-signal" aria-labelledby="attention">
              <h2 id="attention" className="!text-xl">Needs your attention</h2>
              <ul className="mt-3 grid gap-2">{urgent.map((u) => <li key={u.id}><Link className="link font-semibold" href={`/tracker/${u.id}`}>{u.title}</Link><span className="block text-muted">{u.why}</span></li>)}</ul>
            </section>
          )}
          <ul className="mb-10 flex flex-wrap gap-x-8 gap-y-3" aria-label="Applications by stage">{groups.map(({ s, items }) => <li key={s}><strong className="font-display text-2xl tabular-nums">{items.length}</strong> <span className="text-muted">{APPLICATION_STATUSES[s]}</span></li>)}</ul>
          {groups.filter((g) => g.items.length > 0).map(({ s, items }) => (
            <section key={s} className="mb-10" aria-labelledby={`g-${s}`}>
              <h2 id={`g-${s}`}>{APPLICATION_STATUSES[s]}</h2>
              <ul className="mt-3">{items.map(({ application: a, listing: l }) => {
                const days = daysUntil(l, now, timezone);
                const over = l.availability === 'closed' || l.availability === 'expired';
                return (
                  <li key={a.id} className="grid gap-x-8 gap-y-3 border-t border-line py-4 sm:grid-cols-[1fr_12rem]">
                    <div>
                      <h3><Link className="link" href={`/tracker/${a.id}`}>{l.title}</Link></h3>
                      <p className="text-muted">{l.organization}</p>
                      <p className="mt-1">{a.nextAction ? <>Next: {a.nextAction}{a.nextActionOn && ` by ${formatDate(a.nextActionOn)}`}</> : <span className="text-muted">No next step set</span>}</p>
                      <p className={!over && days !== null && days >= 0 && days <= 3 && ['interested', 'preparing'].includes(s) ? 'text-alert' : 'text-muted'}>{a.appliedOn ? `Applied ${formatDate(a.appliedOn)}` : over ? 'Listing is no longer open' : l.deadlineOn && days !== null ? (days < 0 ? 'Deadline date has passed' : days === 0 ? 'Deadline is today' : `Deadline in ${days} day${days === 1 ? '' : 's'}`) : l.deadlineKind === 'rolling' ? rollingLabel(l.category) : 'Deadline not confirmed'}</p>
                    </div>
                    <StatusSelect key={a.status} applicationId={a.id} status={s} label={`Stage for ${l.title}`} moves />
                  </li>
                );
              })}</ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
