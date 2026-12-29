import { sql, type SQL } from 'drizzle-orm';
import {
  bigint, boolean, check, customType, date, index, integer, jsonb, numeric, pgPolicy, pgTable, primaryKey, text,
  timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });
const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => instant('created_at').notNull().defaultNow();
const updated = () => instant('updated_at').notNull().defaultNow();
const list = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

/* ------------------------------------------------------------------ */
/* Accounts. Table shapes follow Better Auth's core schema.            */
/* ------------------------------------------------------------------ */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** 'student' or 'admin'. Only settable from the server (scripts/grant-admin.ts). */
  role: text('role').notNull().default('student'),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [check('user_role_known', sql`${t.role} in ('student','admin')`)]).enableRLS();

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: instant('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: created(),
  updatedAt: updated(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (t) => [index('session_user_idx').on(t.userId)]).enableRLS();

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: instant('access_token_expires_at'),
  refreshTokenExpiresAt: instant('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index('account_user_idx').on(t.userId)]).enableRLS();

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: instant('expires_at').notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]).enableRLS();

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
}).enableRLS();

/** Fixed-window counters for this app's own endpoints. */
export const apiRateLimits = pgTable('api_rate_limits', {
  key: text('key').notNull(),
  windowStart: instant('window_start').notNull(),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]).enableRLS();

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export const categories = pgTable('categories', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  plural: text('plural').notNull(),
  description: text('description').notNull(),
  position: integer('position').notNull().default(0),
  visible: boolean('visible').notNull().default(true),
}).enableRLS();

export const sources = pgTable('sources', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  domain: text('domain').notNull(),
  homepage: text('homepage').notNull(),
  /** employer_feed, contest_platform, open_dataset, reviewed_registry, community */
  sourceType: text('source_type').notNull(),
  /** Official sources outrank aggregators when records are merged. */
  isOfficial: boolean('is_official').notNull(),
  retrievalMethod: text('retrieval_method').notNull(),
  adapter: text('adapter').notNull(),
  config: jsonb('config').notNull().$type<Record<string, unknown>>().default({}),
  permissionNote: text('permission_note').notNull(),
  documentationUrl: text('documentation_url'),
  enabled: boolean('enabled').notNull().default(true),
  syncIntervalMinutes: integer('sync_interval_minutes').notNull(),
  staleAfterHours: integer('stale_after_hours').notNull(),
  lastSyncAt: instant('last_sync_at'),
  lastSuccessfulSyncAt: instant('last_successful_sync_at'),
  nextSyncAt: instant('next_sync_at'),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  /** never_synced, healthy, degraded, failing */
  healthStatus: text('health_status').notNull().default('never_synced'),
  lastError: text('last_error'),
  createdAt: created(),
}, (t) => [check('sources_interval_floor', sql`${t.syncIntervalMinutes} >= 60`)]).enableRLS();

export type KeyDate = { label: string; date: string; note?: string };
export type FieldConflict = { field: string; kept: string | null; other: string | null; sourceId: string; seenAt: string };

export const opportunities = pgTable('opportunities', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  organization: text('organization').notNull(),
  category: text('category').notNull().references(() => categories.slug),
  subcategory: text('subcategory').notNull().default('other'),
  /** Written by the organizer, or by this project's reviewers. `descriptionOrigin` says which. */
  description: text('description'),
  descriptionOrigin: text('description_origin').notNull().default('source'),
  officialUrl: text('official_url').notNull(),
  applicationUrl: text('application_url'),
  canonicalUrl: text('canonical_url').notNull(),

  locationText: text('location_text'),
  city: text('city'),
  region: text('region'),
  /** ISO 3166-1 alpha-2. A listing can be offered in several countries. */
  countries: list('countries'),
  participationMode: text('participation_mode').notNull().default('unspecified'),

  /** global, global_except, countries, unspecified. Never guessed. */
  eligibilityScope: text('eligibility_scope').notNull().default('unspecified'),
  eligibilityCountries: list('eligibility_countries'),
  excludedCountries: list('excluded_countries'),
  /** Empty means the source did not say. */
  educationLevels: list('education_levels'),
  gradYearMin: integer('grad_year_min'),
  gradYearMax: integer('grad_year_max'),
  /** "Must have finished N years of study by the summer of YEAR." */
  minYearsCompleted: integer('min_years_completed'),
  yearsCompletedBy: integer('years_completed_by'),
  minAge: integer('min_age'),
  eligibilityNotes: text('eligibility_notes'),
  /** True only when every published criterion is captured in the structured fields above. */
  eligibilityComplete: boolean('eligibility_complete').notNull().default(false),
  workAuthorization: text('work_authorization'),
  experienceRequirements: text('experience_requirements'),
  beginnerFriendly: boolean('beginner_friendly'),
  skills: list('skills'),

  /** paid, unpaid, not_disclosed, not_applicable */
  compensationType: text('compensation_type').notNull().default('not_disclosed'),
  compensationDetails: text('compensation_details'),
  compensationMin: numeric('compensation_min', { precision: 14, scale: 2 }),
  compensationMax: numeric('compensation_max', { precision: 14, scale: 2 }),
  compensationCurrency: text('compensation_currency'),
  compensationInterval: text('compensation_interval'),
  /** free, paid, not_specified. Free is only set when the source says so. */
  feeStatus: text('fee_status').notNull().default('not_specified'),
  feeDetails: text('fee_details'),
  benefits: list('benefits'),
  prizeDetails: text('prize_details'),
  teamMin: integer('team_min'),
  teamMax: integer('team_max'),
  themes: list('themes'),
  requiredDocuments: list('required_documents'),
  applicationInstructions: text('application_instructions'),
  duration: text('duration'),

  opensOn: date('opens_on', { mode: 'string' }),
  opensAt: instant('opens_at'),
  /** exact, date_only, rolling, not_confirmed */
  deadlineKind: text('deadline_kind').notNull().default('not_confirmed'),
  deadlineOn: date('deadline_on', { mode: 'string' }),
  deadlineAt: instant('deadline_at'),
  deadlineTimezone: text('deadline_timezone'),
  deadlineNote: text('deadline_note'),
  eventStart: date('event_start', { mode: 'string' }),
  eventEnd: date('event_end', { mode: 'string' }),
  eventStartAt: instant('event_start_at'),
  keyDates: jsonb('key_dates').notNull().$type<KeyDate[]>().default([]),

  /**
   * First instant at which the listing is certainly over. Derived from the deadline or event end in
   * src/lib/dates.ts. Availability is computed from this at read time, so a stopped worker can never
   * leave an expired listing looking open.
   */
  expiresAt: instant('expires_at'),
  /** open = the source shows it accepting applications; not_yet_open = the source says it opens later. */
  openEvidence: text('open_evidence'),
  closedAt: instant('closed_at'),
  /** removed_from_source, closed_by_admin */
  closedReason: text('closed_reason'),

  verificationStatus: text('verification_status').notNull().default('needs_verification'),
  verificationMethod: text('verification_method'),
  verificationNote: text('verification_note'),
  lastVerifiedAt: instant('last_verified_at'),
  staleAfterHours: integer('stale_after_hours').notNull().default(336),
  conflicts: jsonb('conflicts').notNull().$type<FieldConflict[]>().default([]),
  /** Fields corrected by an administrator. Synchronization leaves them alone. */
  lockedFields: list('locked_fields'),

  firstDiscoveredAt: instant('first_discovered_at').notNull().defaultNow(),
  createdAt: created(),
  updatedAt: updated(),

  searchText: text('search_text').notNull().default(''),
  search: tsvector('search').generatedAlwaysAs((): SQL => sql`setweight(to_tsvector('english', ${opportunities.title} || ' ' || ${opportunities.organization}), 'A') || setweight(to_tsvector('english', ${opportunities.searchText}), 'B') || setweight(to_tsvector('english', left(coalesce(${opportunities.description}, ''), 20000)), 'D')`),
}, (t) => [
  index('opportunities_search_idx').using('gin', t.search),
  index('opportunities_countries_idx').using('gin', t.countries),
  index('opportunities_category_idx').on(t.category, t.expiresAt),
  index('opportunities_expires_idx').on(t.expiresAt),
  index('opportunities_discovered_idx').on(t.firstDiscoveredAt),
  index('opportunities_canonical_idx').on(t.canonicalUrl),
  check('opportunities_deadline_consistent', sql`
    (${t.deadlineKind} = 'exact' and ${t.deadlineAt} is not null and ${t.deadlineOn} is not null)
    or (${t.deadlineKind} = 'date_only' and ${t.deadlineOn} is not null and ${t.deadlineAt} is null)
    or (${t.deadlineKind} in ('rolling','not_confirmed') and ${t.deadlineOn} is null and ${t.deadlineAt} is null)`),
  check('opportunities_event_order', sql`${t.eventEnd} is null or ${t.eventStart} is null or ${t.eventEnd} >= ${t.eventStart}`),
  check('opportunities_verified_has_time', sql`${t.verificationStatus} <> 'verified' or ${t.lastVerifiedAt} is not null`),
  check('opportunities_mode_known', sql`${t.participationMode} in ('remote','hybrid','onsite','unspecified')`),
  check('opportunities_scope_known', sql`${t.eligibilityScope} in ('global','global_except','countries','unspecified')`),
  check('opportunities_fee_known', sql`${t.feeStatus} in ('free','paid','not_specified')`),
  check('opportunities_compensation_known', sql`${t.compensationType} in ('paid','unpaid','not_disclosed','not_applicable')`),
  check('opportunities_verification_known', sql`${t.verificationStatus} in ('verified','needs_verification','community_submitted','rejected')`),
]).enableRLS();

/** Provenance: every place a listing was seen. Kept when listings are merged. */
export const opportunitySources = pgTable('opportunity_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  sourceId: text('source_id').notNull().references(() => sources.id),
  externalId: text('external_id').notNull(),
  sourceUrl: text('source_url').notNull(),
  contentHash: text('content_hash').notNull(),
  sourceUpdatedAt: instant('source_updated_at'),
  firstSeenAt: instant('first_seen_at').notNull(),
  lastSeenAt: instant('last_seen_at').notNull(),
  missingSince: instant('missing_since'),
}, (t) => [
  unique('opportunity_sources_identity').on(t.sourceId, t.externalId),
  index('opportunity_sources_opportunity_idx').on(t.opportunityId),
]).enableRLS();

export type SyncEvent = { level: 'info' | 'warn' | 'error'; message: string; at: string };

export const syncRuns = pgTable('sync_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceId: text('source_id').notNull().references(() => sources.id, { onDelete: 'cascade' }),
  /** schedule, manual, cli */
  trigger: text('trigger').notNull(),
  /** live = fetched over the network during this run; snapshot = replayed from a saved response; file = read from data/curated. */
  transport: text('transport').notNull(),
  startedAt: instant('started_at').notNull(),
  finishedAt: instant('finished_at'),
  /** running, success, partial, failed */
  status: text('status').notNull(),
  httpRequests: integer('http_requests').notNull().default(0),
  received: integer('received').notNull().default(0),
  relevant: integer('relevant').notNull().default(0),
  created: integer('created').notNull().default(0),
  updated: integer('updated').notNull().default(0),
  unchanged: integer('unchanged').notNull().default(0),
  merged: integer('merged').notNull().default(0),
  rejected: integer('rejected').notNull().default(0),
  closed: integer('closed').notNull().default(0),
  error: text('error'),
  events: jsonb('events').notNull().$type<SyncEvent[]>().default([]),
}, (t) => [index('sync_runs_source_idx').on(t.sourceId, t.startedAt)]).enableRLS();

/** Addresses of listings that were merged into another one, so old links keep working. */
export const oldSlugs = pgTable('old_slugs', {
  slug: text('slug').primaryKey(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
}).enableRLS();

export const duplicateCandidates = pgTable('duplicate_candidates', {
  id: uuid('id').primaryKey().defaultRandom(),
  leftId: uuid('left_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  rightId: uuid('right_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  score: numeric('score', { precision: 4, scale: 3 }).notNull(),
  reasons: list('reasons'),
  /** open, merged, distinct */
  status: text('status').notNull().default('open'),
  createdAt: created(),
}, (t) => [
  uniqueIndex('duplicate_pair_idx').on(t.leftId, t.rightId),
  check('duplicate_pair_ordered', sql`${t.leftId} < ${t.rightId}`),
]).enableRLS();

/* ------------------------------------------------------------------ */
/* Moderation                                                          */
/* ------------------------------------------------------------------ */

export const submissions = pgTable('submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  submittedBy: text('submitted_by').references(() => user.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  organization: text('organization').notNull(),
  category: text('category').notNull().references(() => categories.slug),
  officialUrl: text('official_url').notNull(),
  deadlineOn: date('deadline_on', { mode: 'string' }),
  notes: text('notes'),
  /** pending, approved, rejected */
  status: text('status').notNull().default('pending'),
  reviewNote: text('review_note'),
  opportunityId: uuid('opportunity_id').references(() => opportunities.id, { onDelete: 'set null' }),
  createdAt: created(),
  reviewedAt: instant('reviewed_at'),
}, (t) => [index('submissions_status_idx').on(t.status, t.createdAt)]).enableRLS();

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  reportedBy: text('reported_by').references(() => user.id, { onDelete: 'set null' }),
  /** wrong_deadline, wrong_details, closed, suspicious, broken_link, other */
  reason: text('reason').notNull(),
  details: text('details'),
  /** open, resolved, dismissed */
  status: text('status').notNull().default('open'),
  createdAt: created(),
  resolvedAt: instant('resolved_at'),
}, (t) => [index('reports_status_idx').on(t.status, t.createdAt)]).enableRLS();

/** Append-only record of administrator actions. */
export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  details: jsonb('details').notNull().$type<Record<string, unknown>>().default({}),
  createdAt: created(),
}, (t) => [index('audit_log_created_idx').on(t.createdAt)]).enableRLS();

/* ------------------------------------------------------------------ */
/* Private student data. Row-level security ties every row to its user */
/* (see src/db/client.ts: withUser).                                   */
/* ------------------------------------------------------------------ */

const ownRows = (table: string) =>
  pgPolicy(`${table}_owner`, {
    as: 'permissive',
    for: 'all',
    to: 'public',
    using: sql`user_id = current_setting('app.user_id', true)`,
    withCheck: sql`user_id = current_setting('app.user_id', true)`,
  });
const owner = () => text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' });

export const profiles = pgTable('profiles', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  country: text('country'),
  region: text('region'),
  city: text('city'),
  university: text('university'),
  educationLevel: text('education_level'),
  course: text('course'),
  graduationYear: integer('graduation_year'),
  programYears: integer('program_years'),
  isAdult: boolean('is_adult'),
  skills: list('skills'),
  interests: list('interests'),
  preferredCategories: list('preferred_categories'),
  preferredLocations: list('preferred_locations'),
  /** any, remote_only, prefer_remote, prefer_onsite */
  remotePreference: text('remote_preference').notNull().default('any'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  remindersEnabled: boolean('reminders_enabled').notNull().default(true),
  reminderHours: integer('reminder_hours').array().notNull().default(sql`'{168,72,24}'::integer[]`),
  createdAt: created(),
  updatedAt: updated(),
}, () => [ownRows('profiles')]).enableRLS();

export const savedOpportunities = pgTable('saved_opportunities', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  savedAt: instant('saved_at').notNull().defaultNow(),
}, (t) => [unique('saved_once').on(t.userId, t.opportunityId), ownRows('saved_opportunities')]).enableRLS();

/** A search the student wants to come back to. `query` is the canonical address query, so each is stored once. */
export const savedSearches = pgTable('saved_searches', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  query: text('query').notNull(),
  createdAt: instant('created_at').notNull().defaultNow(),
  seenAt: instant('seen_at').notNull().defaultNow(),
}, (t) => [unique('search_saved_once').on(t.userId, t.query), ownRows('saved_searches')]).enableRLS();

export const applications = pgTable('applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('interested'),
  appliedOn: date('applied_on', { mode: 'string' }),
  notes: text('notes'),
  nextAction: text('next_action'),
  nextActionOn: date('next_action_on', { mode: 'string' }),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  unique('application_once').on(t.userId, t.opportunityId),
  check('application_status_known', sql`${t.status} in ('interested','preparing','applied','assessment','interview','accepted','rejected','withdrawn')`),
  ownRows('applications'),
]).enableRLS();

export const applicationEvents = pgTable('application_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  createdAt: created(),
}, (t) => [index('application_events_idx').on(t.applicationId, t.createdAt), ownRows('application_events')]).enableRLS();

export const checklistItems = pgTable('checklist_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  done: boolean('done').notNull().default(false),
  position: integer('position').notNull().default(0),
}, (t) => [index('checklist_application_idx').on(t.applicationId), ownRows('checklist_items')]).enableRLS();

/** Reminders, delivered inside the app. `channel` leaves room for email or push later. */
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: owner(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id, { onDelete: 'cascade' }),
  /** deadline or event */
  kind: text('kind').notNull().default('deadline'),
  hoursBefore: integer('hours_before').notNull(),
  channel: text('channel').notNull().default('in_app'),
  scheduledAt: instant('scheduled_at').notNull(),
  sentAt: instant('sent_at'),
  /** scheduled, sent, dismissed, cancelled */
  status: text('status').notNull().default('scheduled'),
  createdAt: created(),
}, (t) => [
  unique('notification_once').on(t.userId, t.opportunityId, t.kind, t.hoursBefore, t.channel),
  index('notifications_due_idx').on(t.status, t.scheduledAt),
  ownRows('notifications'),
]).enableRLS();

export type Opportunity = Omit<typeof opportunities.$inferSelect, 'search'>;
export type NewOpportunity = typeof opportunities.$inferInsert;
export type Source = typeof sources.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type Application = typeof applications.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type SyncRun = typeof syncRuns.$inferSelect;
