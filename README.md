# Opportunity Radar

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

I'm an AI and ML student in India, and finding internships, hackathons and research programs means checking dozens of sites, group chats and posts that are often out of date. I wanted one place that shows what is open, whether I can actually apply, and how many days are left.

Opportunity Radar collects opportunities from official feeds and organizer pages. Every listing links to the page it came from and says when it was last checked. If a deadline or a rule is not published, it says so instead of guessing.

![Homepage with a radar of real deadlines](docs/images/home.png)

On the radar, each dot is a real deadline or start date. The closer to the centre, the less time is left.

## What it does

- **Finds:** internships, hackathons and coding contests, ambassador programs, research, builder programs and developer events, with search and filters for India, remote, no fee, closing soon and more.
- **Checks eligibility:** compares my year, degree and country with the published rules and shows each one as met, not met or not published. It tells me CERN's summer program needs three completed years and I will only have two.
- **Explains matches:** "Recommended because it matches your interest in AI and machine learning…" The scoring is a short list of points, not a black box.
- **Tracks applications:** stages, notes, next step, document checklist and a timeline.
- **Reminds:** in-app reminders 7, 3 and 1 days before, a calendar, and `.ics` export.
- **Takes suggestions:** students can suggest opportunities. A moderator checks them before they appear.
- **Admin area:** source health, failed reads, corrections, duplicates, reports and an action log that cannot be edited.

| Search | Eligibility | Phone |
|---|---|---|
| ![Search](docs/images/explore.png) | ![Eligibility check](docs/images/detail.png) | ![Phone](docs/images/phone.png) |

## Where the listings come from

19 sources in the first version: 16 employer job feeds (Greenhouse, Lever and Ashby, all through their documented public APIs), the Codeforces API, the open confs.tech dataset, and 20 programs read by hand from their official pages.

Devpost forbids automated reading, so it is not used. The full list, with every source I rejected and why, is in [docs/SOURCES.md](docs/SOURCES.md).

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

## How this was built: AI-assisted, human-directed

This project was built **with AI assistance**. I want it to be obvious which parts are my own work.

| Part of the work | Who did it |
|---|---|
| The idea, the product brief, the categories, the data-integrity rules (never invent a deadline, fee or eligibility) and the quality gates | Me |
| Source research, architecture, code, tests, reading the 20 program pages, and the first draft of this README | AI-assisted: Claude (Anthropic) |
| The listings | The employers and organizers linked on each page, and the confs.tech community |
| Checking that it is correct | Automated tests, including tests that were proven to fail when the code is broken on purpose |

If I rewrite or extend parts myself, I will list them here.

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
- Reminders appear in the app only. There is no email yet, and so no password reset.

## More

[Architecture](docs/ARCHITECTURE.md), [Sources](docs/SOURCES.md), [Reviewing programs](docs/CURATION.md), [Deployment](docs/DEPLOYMENT.md), [Status and roadmap](docs/STATUS.md)

Listings belong to their organizers. Always confirm details on the official page before applying.
