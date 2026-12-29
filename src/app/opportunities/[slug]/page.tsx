import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Countdown, ReminderPicker, ReportForm, SaveButton, ShareButton, TrackButton } from '@/components/actions';
import { ListingRow } from '@/components/listing';
import { AvailabilityTag, External, TrustTag } from '@/components/ui';
import { REPORT_REASONS } from '@/contracts';
import { evaluateEligibility, VERDICT_LABEL } from '@/lib/eligibility';
import { daysUntil, formatAgo, formatDate, formatInstant, formatRange } from '@/lib/dates';
import { describeHours, planReminders } from '@/lib/reminders';
import { CATEGORY_DEFAULTS, countryName, DEFAULT_REMINDER_HOURS, EDUCATION_LEVELS, PARTICIPATION_MODES, rollingLabel, SUBCATEGORIES, type CategorySlug, type EducationLevel, type ParticipationMode, type Subcategory } from '@/lib/taxonomy';
import { hostOf, KNOWN_PLATFORMS, siteOf } from '@/lib/url';
import { listingWarnings } from '@/lib/warnings';
import { skillKey } from '@/lib/aliases';
import { googleCalendarUrl } from '@/lib/ics';
import { calendarEntries } from '@/server/calendar';
import { getListing, getProvenance, similarListings } from '@/server/listings';
import { remindersFor } from '@/server/student';
import { relations, viewContext } from '@/server/view';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getListing((await params).slug);
  if (!l) return { title: 'Listing not found' };
  const description = `${CATEGORY_DEFAULTS[l.category as CategorySlug].name} by ${l.organization}. ${l.deadlineOn ? `Deadline ${formatDate(l.deadlineOn)}.` : 'Deadline not confirmed.'}`;
  return { title: `${l.title}, ${l.organization}`, description, alternates: { canonical: `/opportunities/${l.slug}` }, openGraph: { title: l.title, description }, robots: l.availability === 'closed' || l.availability === 'expired' ? { index: false } : undefined };
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt>{name}</dt><dd>{children || <span className="text-muted">Not specified</span>}</dd></>;

export default async function OpportunityPage({ params }: Props) {
  const { slug } = await params;
  const l = await getListing(slug);
  if (!l) notFound();
  // This listing was merged into another one, which keeps its own address.
  if (l.slug !== slug) permanentRedirect(`/opportunities/${l.slug}`);
  const { viewer, profile, timezone, now } = await viewContext();
  const [provenance, reminders, similar] = await Promise.all([getProvenance(l.id), viewer ? remindersFor(viewer.id, l.id) : [], similarListings(l, profile)]);
  const related = await relations(viewer?.id, [l, ...similar]);
  const have = new Set((profile?.skills ?? []).map(skillKey));
  const shared = l.skills.filter((s) => have.has(skillKey(s))).length;
  const entry = calendarEntries(l)[0];
  const mine = related.get(l.id);
  const over = l.availability === 'closed' || l.availability === 'expired';
  const days = daysUntil(l, now, timezone);
  const eligibility = evaluateEligibility(l, profile ?? { country: null, educationLevel: null, graduationYear: null, programYears: null, isAdult: null });
  const warnings = listingWarnings(l);
  const apply = l.applicationUrl;
  const applySite = apply ? (KNOWN_PLATFORMS[siteOf(apply) ?? ''] ?? hostOf(apply)) : null;
  const hours = [...new Set([...(profile?.reminderHours ?? DEFAULT_REMINDER_HOURS), ...reminders.map((r) => r.hoursBefore)])].sort((a, b) => b - a);
  const plan = planReminders(l, hours, timezone, now);
  const scope = l.eligibilityScope === 'global' ? 'Any country' : l.eligibilityScope === 'global_except' ? `Worldwide, with exclusions${l.excludedCountries.length ? ` (${l.excludedCountries.map(countryName).join(', ')})` : ''}` : l.eligibilityScope === 'countries' ? l.eligibilityCountries.map(countryName).join(', ') : null;
  const pay = l.compensationMin || l.compensationMax ? `${[...new Set([l.compensationMin, l.compensationMax].filter(Boolean).map((n) => Number(n).toLocaleString('en-IN')))].join(' to ')} ${l.compensationCurrency ?? ''} ${l.compensationInterval ?? ''}`.trim() : l.compensationDetails;
  const mark = { met: ['Met', 'text-clear'], unmet: ['Not met', 'text-alert'], unknown_profile: ['Needs your details', 'text-signal'], not_published: ['Not published', 'text-muted'] } as const;

  return (
    <article className="pt-8">
      <nav aria-label="Breadcrumb" className="text-muted"><Link className="link" href="/opportunities">All opportunities</Link> / <Link className="link" href={CATEGORY_DEFAULTS[l.category as CategorySlug].path}>{CATEGORY_DEFAULTS[l.category as CategorySlug].plural}</Link></nav>
      <header className="mt-5 max-w-[54rem]">
        <h1>{l.title}</h1>
        <p className="mt-3 text-xl text-muted">{l.organization}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2"><TrustTag trust={l.trust} stale={l.trustIsStale} /><AvailabilityTag value={l.availability} /><span className="text-muted">{l.lastVerifiedAt ? `Last checked ${formatAgo(l.lastVerifiedAt, now)}` : 'Not yet checked against an official page'}</span></div>
      </header>

      {over && <p className="panel mt-6 !border-alert"><strong>{l.availability === 'expired' ? 'This has expired.' : 'This is closed.'}</strong> {l.closedReason === 'removed_from_source' ? 'The organizer’s own feed no longer lists it.' : l.deadlineOn ? `The deadline was ${l.deadlineAt ? formatInstant(l.deadlineAt, timezone) : formatDate(l.deadlineOn)}.` : 'It has already started or finished.'}</p>}
      {l.conflicts.length > 0 && <p className="panel mt-6 !border-signal"><strong>Our sources disagree about the dates.</strong> We show {l.conflicts[0]!.kept}; another source says {l.conflicts[0]!.other}. Trust the official page.</p>}
      {warnings.length > 0 && <section className="panel mt-6 !border-signal" aria-labelledby="warn"><h2 id="warn" className="!text-lg">Check before you apply</h2><ul className="mt-2 grid list-disc gap-1 pl-5">{warnings.map((w) => <li key={w.code}>{w.message}</li>)}</ul></section>}

      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="lg:order-2" aria-label="Deadline and actions">
          <div className="panel grid gap-4 lg:sticky lg:top-6">
            <div>
              <h2 className="!text-lg">Deadline</h2>
              {l.deadlineOn ? (
                <>
                  <p className="mt-1 font-display text-xl font-semibold">{l.deadlineAt ? formatInstant(l.deadlineAt, timezone) : formatDate(l.deadlineOn)}</p>
                  {l.deadlineAt && l.deadlineTimezone && l.deadlineTimezone !== timezone && <p className="hint">Published by the organizer as {formatInstant(l.deadlineAt, l.deadlineTimezone)}, converted to your time.</p>}
                  {!l.deadlineAt && <p className="hint">The organizer published a date but no closing time{days !== null && days >= 0 ? `. ${days === 0 ? 'That is today' : `${days} day${days === 1 ? '' : 's'} away`}` : ''}.</p>}
                </>
              ) : <p className="mt-1 font-display text-xl font-semibold">{l.deadlineKind === 'rolling' ? rollingLabel(l.category) : 'Deadline not confirmed'}</p>}
              {l.deadlineNote && <p className="hint mt-1">{l.deadlineNote}</p>}
              {l.deadlineAt && !over && <div className="mt-3"><Countdown at={l.deadlineAt.toISOString()} /></div>}
            </div>
            {apply && !over && <div><External href={apply} className="btn btn-primary w-full">{l.availability === 'upcoming' ? 'Open application page' : l.category === 'event' ? 'Open event site' : l.category === 'hackathon' ? 'Register' : 'Apply'}</External><p className="hint mt-1.5">Goes to {applySite}</p></div>}
            <SaveButton opportunityId={l.id} title={l.title} saved={mine?.saved ?? false} signedIn={!!viewer} />
            <TrackButton opportunityId={l.id} applicationId={mine?.applicationId ?? null} signedIn={!!viewer} />
            {entry && <a className="btn" href={`/api/calendar/${l.slug}`} download>Add to calendar</a>}
            {entry && !over && <External href={googleCalendarUrl(entry)} className="btn">Add to Google Calendar</External>}
            <ShareButton title={l.title} />
            {viewer && !over && l.deadlineOn && (profile?.remindersEnabled === false ? <p className="hint">Reminders are turned off in <Link className="link" href="/profile">your profile</Link>.</p> : hours.length === 0 ? <p className="hint">Choose reminder times in <Link className="link" href="/profile">your profile</Link> to be reminded.</p> : plan.length > 0 ? <ReminderPicker opportunityId={l.id} active={reminders.map((r) => r.hoursBefore)} choices={plan.map((p) => ({ hours: p.hoursBefore, label: describeHours(p.hoursBefore) }))} formatted={Object.fromEntries(plan.map((p) => [p.hoursBefore, formatInstant(p.scheduledAt, timezone)]))} /> : <p className="hint">The deadline is too close for your reminder times.</p>)}
          </div>
        </aside>

        <div className="min-w-0">
          <section aria-labelledby="eligibility">
            <h2 id="eligibility">Can you apply?</h2>
            <p className="mt-3 font-display text-lg font-semibold">{profile ? VERDICT_LABEL[eligibility.verdict] : 'Published criteria'}</p>
            {!profile && <p className="text-muted"><Link className="link" href={viewer ? '/profile' : `/sign-up?next=/opportunities/${l.slug}`}>{viewer ? 'Complete your profile' : 'Create an account'}</Link> to compare these with your own details.</p>}
            <ul className="mt-4">{eligibility.checks.map((c) => <li key={c.criterion} className="grid gap-x-5 border-t border-line py-3 sm:grid-cols-[9rem_1fr_auto]"><strong className="font-semibold">{c.criterion}</strong><span>{c.detail}</span><span className={mark[c.state][1]}>{!profile && c.state === 'unknown_profile' ? '' : mark[c.state][0]}</span></li>)}</ul>
            {l.eligibilityNotes && <div className="mt-4"><h3>In the {l.descriptionOrigin === 'source' ? 'posting’s own' : 'organizer’s'} terms</h3><p className="prose-text mt-1">{l.eligibilityNotes}</p></div>}
            {l.workAuthorization && <div className="mt-4"><h3>Work authorization</h3><p className="prose-text mt-1">{l.workAuthorization}</p></div>}
            {profile && eligibility.verdict !== 'not_eligible' && <p className="hint mt-4">This compares your profile with what was published. The organizer makes the final decision.</p>}
          </section>

          <section className="mt-12" aria-labelledby="details">
            <h2 id="details">Details</h2>
            <dl className="facts mt-4">
              <Fact name="Type">{CATEGORY_DEFAULTS[l.category as CategorySlug].name}{l.subcategory !== 'other' && l.subcategory !== l.category && `, ${SUBCATEGORIES[l.subcategory as Subcategory].toLowerCase().replace(/^ai /, 'AI ')}`}</Fact>
              {(l.opensOn || l.opensAt) && <Fact name="Applications open">{l.opensAt ? formatInstant(l.opensAt, timezone) : formatDate(l.opensOn!)}</Fact>}
              {l.eventStart && <Fact name={l.category === 'hackathon' || l.category === 'event' ? 'Event dates' : 'Program dates'}>{l.eventStartAt ? formatInstant(l.eventStartAt, timezone) : formatRange(l.eventStart, l.eventEnd)}</Fact>}
              {l.keyDates.map((k) => <Fact key={k.label} name={k.label}>{formatDate(k.date)}{k.note && !k.note.startsWith('http') && <span className="hint"> ({k.note})</span>}</Fact>)}
              <Fact name="Location">{l.locationText}</Fact>
              <Fact name="How you take part">{l.participationMode === 'unspecified' ? null : PARTICIPATION_MODES[l.participationMode as ParticipationMode]}</Fact>
              <Fact name="Open to">{scope}</Fact>
              {l.educationLevels.length > 0 && <Fact name="Education">{l.educationLevels.map((e) => EDUCATION_LEVELS[e as EducationLevel]).join(', ')}</Fact>}
              {l.compensationType !== 'not_applicable' && <Fact name="Pay">{l.compensationType === 'unpaid' ? 'Unpaid' : l.compensationType === 'paid' ? (pay ?? 'Paid, amount not disclosed') : <span className="text-muted">Not disclosed</span>}</Fact>}
              <Fact name="Fee to take part">{l.feeStatus === 'not_specified' ? null : `${l.feeStatus === 'free' ? 'None.' : 'Yes.'} ${l.feeDetails ?? ''}`}</Fact>
              {l.prizeDetails && <Fact name="Prizes">{l.prizeDetails}</Fact>}
              {l.teamMax && <Fact name="Team size">{l.teamMin === l.teamMax ? l.teamMax : `${l.teamMin} to ${l.teamMax}`}</Fact>}
              {l.duration && <Fact name="Duration">{l.duration}</Fact>}
              {l.experienceRequirements && <Fact name="Experience">{l.experienceRequirements}</Fact>}
              {l.skills.length > 0 && <Fact name="Skills mentioned">{have.size === 0 ? l.skills.join(', ') : (
                <>
                  <span className="flex flex-wrap gap-1.5">{l.skills.map((s) => <span key={s} className={`tag ${have.has(skillKey(s)) ? 'tag-clear' : ''}`}>{s}{have.has(skillKey(s)) && <><span aria-hidden="true">✓</span><span className="sr-only"> (in your profile)</span></>}</span>)}</span>
                  <span className="hint mt-1.5 block">{shared} of {l.skills.length} {shared === 1 ? 'is' : 'are'} in your profile. These are words the posting uses, not a checklist of requirements.</span>
                </>
              )}</Fact>}
              {l.themes.length > 0 && <Fact name="Themes">{l.themes.join(', ')}</Fact>}
              {l.benefits.length > 0 && <Fact name="Benefits">{l.benefits.join(', ')}</Fact>}
              {l.requiredDocuments.length > 0 && <Fact name="Documents">{l.requiredDocuments.join(', ')}</Fact>}
              {l.applicationInstructions && <Fact name="How to apply">{l.applicationInstructions}</Fact>}
            </dl>
          </section>

          <section className="mt-12" aria-labelledby="about"><h2 id="about">About</h2>{l.description ? <><p className="hint mt-2">{l.descriptionOrigin === 'source' ? `Text from ${l.organization}’s own posting.` : 'Summary written by this project from the official page.'}</p><div className="prose-text mt-3">{l.description}</div></> : <p className="mt-2 text-muted">No description yet. Read the official page.</p>}</section>

          <section className="mt-12" aria-labelledby="source">
            <h2 id="source">Where this came from</h2>
            <dl className="facts mt-4">
              <Fact name="Official page"><External href={l.officialUrl}>{hostOf(l.officialUrl)}</External></Fact>
              <Fact name="How it was checked">{l.verificationMethod}{l.verificationNote && `. ${l.verificationNote}`}</Fact>
              <Fact name="First found">{formatInstant(l.firstDiscoveredAt, timezone)}</Fact>
              <Fact name="Last verified">{l.lastVerifiedAt ? formatInstant(l.lastVerifiedAt, timezone) : 'Never'}</Fact>
              <Fact name="Last changed">{formatInstant(l.updatedAt, timezone)}</Fact>
              {provenance.map((p) => <Fact key={p.name} name={p.isOfficial ? 'Source' : 'Also seen on'}><External href={p.sourceUrl}>{p.name}</External><span className="hint block">{p.method}. {p.missingSince ? `No longer listed there since ${formatInstant(p.missingSince, timezone)}` : `Last seen ${formatAgo(p.lastSeenAt, now)}`}.</span></Fact>)}
            </dl>
            <details className="mt-6"><summary className="link w-fit">Report a problem with this listing</summary><div className="max-w-md"><ReportForm opportunityId={l.id} reasons={REPORT_REASONS} /></div></details>
          </section>
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-14" aria-labelledby="similar">
          <h2 id="similar">Similar opportunities</h2>
          <ul className="mt-5">{similar.map((s) => <ListingRow key={s.id} l={s} now={now} timezone={timezone} signedIn={!!viewer} relation={related.get(s.id)} />)}</ul>
        </section>
      )}
    </article>
  );
}
