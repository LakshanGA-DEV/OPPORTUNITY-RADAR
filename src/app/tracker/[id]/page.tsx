import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ReminderPicker, StatusSelect } from '@/components/actions';
import { ApplicationForm, Checklist, DeleteApplication } from '@/components/application-editor';
import { External } from '@/components/ui';
import { formatDate, formatInstant } from '@/lib/dates';
import { describeHours, planReminders } from '@/lib/reminders';
import { APPLICATION_STATUSES, DEFAULT_REMINDER_HOURS, TERMINAL_APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/taxonomy';
import { requireViewer } from '@/server/session';
import { getApplication, remindersFor } from '@/server/student';
import { viewContext } from '@/server/view';

export const metadata: Metadata = { title: 'Application' };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer(`/tracker/${id}`);
  const data = z.uuid().safeParse(id).success ? await getApplication(viewer.id, id) : null;
  if (!data) notFound();
  const { application: a, listing: l, events, checklist } = data;
  const { profile, timezone, now } = await viewContext();
  const reminders = await remindersFor(viewer.id, l.id);
  const status = a.status as ApplicationStatus;
  const plan = planReminders(l, [...new Set([...(profile?.reminderHours ?? DEFAULT_REMINDER_HOURS), ...reminders.map((r) => r.hoursBefore)])], timezone, now);
  return (
    <div className="pt-8">
      <Link className="link" href="/tracker">Back to tracker</Link>
      <h1 className="mt-5">{l.title}</h1>
      <p className="mt-2 text-xl text-muted">{l.organization}</p>
      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid gap-12">
          <section aria-labelledby="plan"><h2 id="plan">Plan</h2><div className="mt-4"><ApplicationForm id={a.id} initial={a} /></div></section>
          <section aria-labelledby="docs"><h2 id="docs">Documents</h2><div className="mt-3"><Checklist applicationId={a.id} items={checklist} /></div></section>
          <section aria-labelledby="history"><h2 id="history">Progress</h2>
            <ol className="mt-4 border-l-2 border-line pl-5">{events.map((e) => <li key={e.id} className="relative pb-5 before:absolute before:-left-[1.62rem] before:top-2 before:size-2.5 before:rounded-full before:bg-signal"><strong className="font-semibold">{e.fromStatus ? `Moved to ${APPLICATION_STATUSES[e.toStatus as ApplicationStatus]}` : `Added as ${APPLICATION_STATUSES[e.toStatus as ApplicationStatus]}`}</strong><span className="block text-muted">{formatInstant(e.createdAt, timezone)}</span></li>)}</ol>
          </section>
        </div>
        <aside className="grid content-start gap-5">
          <div className="panel grid gap-4">
            <h2 className="!text-lg">Stage</h2>
            <StatusSelect key={status} applicationId={a.id} status={status} label="Application stage" />
            <p><span className="text-muted">Deadline</span><br />{l.deadlineAt ? formatInstant(l.deadlineAt, timezone) : l.deadlineOn ? `${formatDate(l.deadlineOn)} (no time published)` : l.deadlineKind === 'rolling' ? 'Open all year' : 'Deadline not confirmed'}</p>
            {(l.availability === 'closed' || l.availability === 'expired') && <p className="text-alert">This listing is no longer open.</p>}
            <Link className="btn" href={`/opportunities/${l.slug}`}>View listing</Link>
            <External href={l.officialUrl}>Official page</External>
          </div>
          {plan.length > 0 && !TERMINAL_APPLICATION_STATUSES.includes(status) && <div className="panel"><ReminderPicker key={reminders.map((r) => r.id).join()} opportunityId={l.id} active={reminders.map((r) => r.hoursBefore)} choices={plan.map((p) => ({ hours: p.hoursBefore, label: describeHours(p.hoursBefore) }))} formatted={Object.fromEntries(plan.map((p) => [p.hoursBefore, formatInstant(p.scheduledAt, timezone)]))} /></div>}
          <DeleteApplication id={a.id} />
        </aside>
      </div>
    </div>
  );
}
