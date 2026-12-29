# Opportunity Radar

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

I'm an AI and ML student in India, and finding internships, hackathons and research programs means checking dozens of sites, group chats and posts that are often out of date. I wanted one place that shows what is open, whether I can actually apply, and how many days are left.

Opportunity Radar collects opportunities from official feeds and organizer pages. Every listing links to the page it came from and says when it was last checked. If a deadline or a rule is not published, it says so instead of guessing.

**[See it in action](#screenshots)**: every feature, on laptop and phone.

![Homepage with a radar of real deadlines](docs/images/home.png)

On the radar, each dot is a real deadline or start date. The closer to the centre, the less time is left.

## What it does

- **Finds:** internships, hackathons and coding contests, ambassador programs, research, builder programs and developer events.
- **Searches and filters:** by India, city, skill, field, remote, no fee, pay and closing soon. Each active filter can be removed on its own.
- **Ranks for me:** with a profile, roles I'm ruled out of drop to the bottom of a best-match search, and one tick hides them.
- **Checks eligibility:** compares my year, degree and country with the published rules and shows each one as met, not met or not published. It tells me CERN's summer program needs three completed years and I will only have two.
- **Explains matches:** "Recommended because it matches your interest in AI and machine learning…" The scoring is a short list of points, not a black box.
- **Shows my skills:** which skills a posting mentions that are already in my profile, and similar listings below it.
- **Tracks applications:** stages, notes, next step, document checklist, a timeline, a "Needs your attention" list and a spreadsheet (`.csv`) download.
- **Reminds:** in-app reminders before a deadline, which move when the organizer moves the date.
- **Calendar:** month view, `.ics` export and "Add to Google Calendar".
- **Takes suggestions:** students can suggest opportunities. A moderator checks them before they appear.
- **Admin area:** source health, failed reads, corrections, duplicates, reports and an action log that cannot be edited.

## Screenshots

The listings are real ones: job feeds as read on 29 December 2026, and hand-reviewed programs as checked on 22 December. The accounts, notes, suggestion and report are demo entries.

### Finding opportunities

| Browse and closing soon | All opportunities |
|---|---|
| ![Browse and closing soon](docs/images/home-browse.png) | ![All opportunities](docs/images/explore.png) |

| Search, best match first | Removable filters |
|---|---|
| ![Search, best match first](docs/images/search-best-match.png) | ![Removable filters](docs/images/filters.png) |

| Only what I can apply for | Hackathons and contests |
|---|---|
| ![Only what I can apply for](docs/images/eligible-only.png) | ![Hackathons and contests](docs/images/hackathons.png) |

### One listing

| Deadline and actions | Can you apply? |
|---|---|
| ![Deadline and actions](docs/images/detail.png) | ![Can you apply?](docs/images/eligibility.png) |

| Your skills in the posting | Similar opportunities |
|---|---|
| ![Your skills in the posting](docs/images/skills.png) | ![Similar opportunities](docs/images/similar.png) |

| Where it came from | Report a problem |
|---|---|
| ![Where it came from](docs/images/sources-of-listing.png) | ![Report a problem](docs/images/report.png) |

### My account

| Create an account | Profile |
|---|---|
| ![Create an account](docs/images/sign-up.png) | ![Profile](docs/images/profile.png) |

| Discover: reminders and matches | Saved |
|---|---|
| ![Discover: reminders and matches](docs/images/discover.png) | ![Saved](docs/images/saved.png) |

| Application tracker | One application |
|---|---|
| ![Application tracker](docs/images/tracker.png) | ![One application](docs/images/application.png) |

| My calendar | Calendar of everything |
|---|---|
| ![My calendar](docs/images/calendar-mine.png) | ![Calendar of everything](docs/images/calendar.png) |

| Suggest an opportunity | Sources |
|---|---|
| ![Suggest an opportunity](docs/images/suggest.png) | ![Sources](docs/images/sources.png) |

### Admin

| Overview | Listings to check |
|---|---|
| ![Overview](docs/images/admin.png) | ![Listings to check](docs/images/admin-listings.png) |

| Correct a listing | Moderation |
|---|---|
| ![Correct a listing](docs/images/admin-edit.png) | ![Moderation](docs/images/admin-moderation.png) |

| Possible duplicates | Sources |
|---|---|
| ![Possible duplicates](docs/images/admin-duplicates.png) | ![Sources](docs/images/admin-sources.png) |

| Categories | Logs |
|---|---|
| ![Categories](docs/images/admin-categories.png) | ![Logs](docs/images/admin-logs.png) |

### Light theme and phone

| Light theme | Light theme, one listing |
|---|---|
| ![Light theme](docs/images/light-home.png) | ![Light theme, one listing](docs/images/light-detail.png) |

| Home | Listing | Tracker | Menu |
|---|---|---|---|
| ![Home](docs/images/phone.png) | ![Listing](docs/images/phone-listing.png) | ![Tracker](docs/images/phone-tracker.png) | ![Menu](docs/images/phone-menu.png) |

## Where the listings come from

19 employer job feeds (Greenhouse, Lever and Ashby, all through their documented public APIs), the Codeforces API, the open confs.tech dataset, and 20 programs read by hand from their official pages. One of the employer feeds, Enterpret, is turned off because the company moved to a hiring system this app cannot read yet.

Devpost forbids automated reading, so it is not used. The full list, with every source I rejected and why, is in [docs/SOURCES.md](docs/SOURCES.md).

## How accurate is it?

Degree, graduation year, pay, duration, field and country are read from posting text by rules. On 22 internship postings from three employers the rules had not been written against, 119 of 130 answers were right on the first run (91.5%, up from 88.5% with the earlier rules). I then fixed what that run exposed. Method and limits: [docs/ACCURACY.md](docs/ACCURACY.md).

## Run it

Needs Node 22 or newer. No Docker and no accounts needed.

```bash
npm install
npm run setup                    # creates .env.local with new secrets
npm run db:start                 # local PostgreSQL; keep it running
```

In a second terminal:

```bash
npm run db:migrate
npm run db:bootstrap
npm run sync -- --all            # reads every source, takes about a minute
npm run dev                      # http://localhost:3000
```

To use the admin area, create an account in the app and run `npm run admin:grant -- you@example.com`. To keep listings fresh, leave `npm run worker` running or repeat `npm run sync`.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js, React, TypeScript (strict), Tailwind CSS | Pages render on the server, and search works even without JavaScript |
| Database | PostgreSQL with Drizzle | Full-text search, and row-level security for private data |
| Sign-in | Better Auth | Passwords and sessions stay in my own database |
| Tests | Vitest, Playwright, axe | Logic, real database, real browser and accessibility |

## Tests

```bash
npm run lint && npm run typecheck
npm test                                        # rules and adapters
npm run db:start                                # in another terminal, then create the test database once:
npm run db:create-test
npm run test:integration                        # real PostgreSQL
npx playwright install chromium
npm run build && npm run test:e2e               # real browser
npm run sources:check                           # contacts every live source
```

Results and open problems: [docs/STATUS.md](docs/STATUS.md).

## Limits

- It is not deployed. It runs on your own computer.
- Most employers do not publish a deadline, so most internships say "Deadline not confirmed".
- Ambassador programs and fellowships need a person to re-read their pages every 14 days. Until someone does, they show "Due for re-checking".
- Posting text is read by rules, so unusual wording can be missed. Always check the official page.
- Reminders appear in the app only. There is no email yet, and so no password reset.

## More

[Architecture](docs/ARCHITECTURE.md), [Sources](docs/SOURCES.md), [Accuracy](docs/ACCURACY.md), [Reviewing programs](docs/CURATION.md), [Deployment](docs/DEPLOYMENT.md), [Status and roadmap](docs/STATUS.md)

Listings belong to their organizers. Always confirm details on the official page before applying.
