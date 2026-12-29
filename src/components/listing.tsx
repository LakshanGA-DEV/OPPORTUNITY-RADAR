import Link from 'next/link';
import type { ReactNode } from 'react';
import { daysUntil, daysUntilStart, formatDate } from '@/lib/dates';
import type { Recommendation } from '@/lib/recommend';
import { VERDICT_LABEL } from '@/lib/eligibility';
import { CATEGORY_DEFAULTS, PARTICIPATION_MODES, rollingLabel, type CategorySlug, type ParticipationMode } from '@/lib/taxonomy';
import type { Listing } from '@/server/listings';
import { SaveButton } from './actions';
import { AvailabilityTag, TrustTag } from './ui';

export type Relation = { saved: boolean; applicationId: string | null; status: string | null };

/** The left column: how far away the deadline is, or the most useful date instead. */
export function Range({ l, now, timezone }: { l: Listing; now: Date; timezone: string }) {
  if (l.availability === 'closed' || l.availability === 'expired') return <div className="range"><span>{l.availability === 'closed' ? 'Closed' : 'Expired'}{l.deadlineOn && <><br />{formatDate(l.deadlineOn, 'short')}</>}</span></div>;
  const days = daysUntil(l, now, timezone);
  if (days !== null) {
    if (l.availability === 'upcoming' && days > 60) return <div className="range"><span>Opens later<br />Due {formatDate(l.deadlineOn!, 'short')}</span></div>;
    // A date-only deadline can still be open somewhere after it has passed here.
    if (days < 0) return <div className="range range-near"><span>Deadline date has passed</span></div>;
    if (days === 0) return <div className="range range-near"><strong>Today</strong><span>last day</span></div>;
    return <div className={`range ${days <= 3 ? 'range-near' : days <= 14 ? 'range-soon' : ''}`}><strong>{days}</strong><span>{days === 1 ? 'day left' : 'days left'}</span></div>;
  }
  if (l.deadlineKind === 'rolling') return <div className="range"><span>{rollingLabel(l.category)}</span></div>;
  const starts = daysUntilStart(l, now, timezone);
  if (starts !== null && starts >= 0 && starts <= 30) return <div className="range"><strong>{starts === 0 ? 'Today' : starts}</strong><span>{starts === 0 ? 'starts' : starts === 1 ? 'day until it starts' : 'days until it starts'}</span></div>;
  if (l.eventStart) return <div className="range"><span>{l.category === 'internship' || l.category === 'builder' ? 'Starts' : 'On'} {formatDate(l.eventStart, 'short')}</span></div>;
  return <div className="range"><span>Deadline not confirmed</span></div>;
}

export function ListingRow({ l, now, timezone, relation, signedIn, recommendation, note }: { l: Listing; now: Date; timezone: string; relation?: Relation; signedIn: boolean; recommendation?: Recommendation | null; note?: ReactNode }) {
  const facts = [
    CATEGORY_DEFAULTS[l.category as CategorySlug].name,
    l.participationMode !== 'unspecified' && PARTICIPATION_MODES[l.participationMode as ParticipationMode],
    l.feeStatus === 'free' && 'No fee',
    l.compensationType === 'paid' && 'Paid', l.compensationType === 'unpaid' && 'Unpaid',
    l.teamMax && (l.teamMin === l.teamMax ? `Teams of ${l.teamMax}` : `Teams of ${l.teamMin} to ${l.teamMax}`),
  ].filter(Boolean) as string[];
  return (
    <li className="row">
      <Range l={l} now={now} timezone={timezone} />
      <div className="min-w-0">
        <h3><Link href={`/opportunities/${l.slug}`}>{l.title}</Link></h3>
        <p className="flex flex-wrap gap-x-4 text-muted"><span>{l.organization}</span>{l.locationText && l.locationText !== l.organization && <span>{l.locationText}</span>}</p>
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Key facts">
          {facts.map((f) => <li key={f} className="tag">{f}</li>)}
          {l.availability !== 'open' && <li><AvailabilityTag value={l.availability} /></li>}
          <li><TrustTag trust={l.trust} stale={l.trustIsStale} /></li>
        </ul>
        {recommendation?.explanation && <p className="mt-2 text-[.97rem]">{recommendation.explanation} <span className="text-muted">{VERDICT_LABEL[recommendation.eligibility.verdict]}.</span></p>}
        {recommendation?.eligibility.verdict === 'not_eligible' && <p className="mt-2 text-[.97rem] text-alert">{VERDICT_LABEL.not_eligible}.</p>}
        {note}
      </div>
      <SaveButton opportunityId={l.id} title={l.title} saved={relation?.saved ?? false} signedIn={signedIn} compact />
    </li>
  );
}
