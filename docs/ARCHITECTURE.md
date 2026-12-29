# Architecture

One Next.js app and one PostgreSQL database. No queue, cache or AI service: nothing here needs them yet.

```mermaid
flowchart LR
  S[Source list] --> A[Adapter]
  A -->|allowlisted host, retries, rate limits| T[Transport]
  T --> A --> N[Normalized record]
  N --> V{Valid?}
  V -->|no| L[(Run log)]
  V -->|yes| D[Duplicate check]
  D --> M[Merge or insert, keep every source]
  M --> DB[(PostgreSQL)]
  DB --> W[Pages and API]
  C[Scheduler: worker, cron or CLI] --> S
```

| Folder | What is in it |
|---|---|
| `src/ingest` | Source list, adapters, network transport, text extraction, duplicate detection, merging, the sync pipeline |
| `src/lib` | Pure rules with no database: dates, eligibility, recommendations, reminders, calendar and spreadsheet files, filter links, spellings, warnings |
| `src/db` | Schema and the per-student database connection |
| `src/server` | Sign-in, API guard, search, student and admin services |
| `src/contracts` | Request types shared by the API, pages and tests |
| `src/app`, `src/components` | Pages, API routes and interface |

## Decisions worth knowing

**Availability is never stored.** The database keeps instants (`expires_at`, `opens_at`, `closed_at`) and evidence. Open, upcoming, closed and expired are worked out when a page is read. If the background worker stops for a week, expired listings still disappear on time. The same goes for "Verified": it lapses by itself.

**The six statuses in the brief became two.** *Verification* (verified, needs verification, community submitted, rejected) and *availability* (open, opens later, not confirmed, closed, expired) answer different questions, and one listing needs both.

**A date stays a date.** If an organizer publishes "10 January", no time is invented. It expires when that date is over in the organizer's timezone, or everywhere on Earth when no timezone is given. The database rejects contradictory combinations.

**Duplicates.** Automatic merging needs the same canonical page or agreement on every identifying fact. Similar titles, different cities, different numbers ("Round 1143" and "Round 1144") or different dates block it. Uncertain pairs go to an administrator. Official sources outrank community datasets; date disagreements are shown, not hidden.

**Eligibility and matching are separate.** The match score is a fixed list of points in `src/lib/recommend.ts`. Eligibility is checked rule by rule. A failed rule always beats a high score.

**Reminders follow the deadline.** When a sync or an administrator moves a deadline, waiting reminders are rescheduled, and one already shown comes back if the deadline was extended past it.

**Search order.** The words decide the order of a best-match search. For a student with a profile, listings whose published criteria rule them out go to the bottom, unless the search is their exact title.

**Privacy is enforced twice.** Services filter by student, and every query on private tables also runs as a restricted PostgreSQL role with row-level security. A forgotten filter returns nothing instead of someone else's notes.

**Failures change nothing.** A source that is down keeps its listings. Its next attempt is delayed (doubling, up to a week) and the error is logged.

## Security

- Sign-in uses Better Auth: hashed passwords, server-side sessions, limited attempts.
- Every API write checks origin, session, input and rate limit in one place (`src/server/http.ts`).
- Admin pages and endpoints answer "not found" to everyone else. Roles can only be granted from the command line.
- Descriptions are converted to plain text and never rendered as HTML. A per-request nonce policy blocks injected scripts.
- Syncs can only contact the hosts in `ALLOWED_HOSTS`, over HTTPS, without redirects, up to 30 MB.
- Administrator actions go to a log the database refuses to edit or delete.

## Database

21 tables. Catalogue: `opportunities`, `opportunity_sources` (many-to-many provenance), `sources`, `sync_runs`, `duplicate_candidates`, `categories`. Private: `profiles`, `saved_opportunities`, `applications`, `application_events`, `checklist_items`, `notifications`. Moderation: `submissions`, `reports`, `audit_log`. The rest belong to sign-in and rate limits. Migrations are in `drizzle/`.
