# Sources

What was checked on 22 December 2026 before any connector was written, and what was decided.

## In use

| Source | How it is read | Access rule | Reads every | Gives deadlines? |
|---|---|---|---|---|
| Reviewed program registry (20 programs) | A person reads the organizer's page and records the facts in [`programs.json`](../data/curated/programs.json) | Short factual summaries written for this project, with links | day (file), re-check after 14 days | Yes, when published |
| Greenhouse boards: CloudSEK, Karya, Razorpay, Stripe, Databricks, Rubrik, Cloudflare, Figma, MongoDB, SingleStore, Point72 | [Job Board API](https://developers.greenhouse.io/job-board.html) | Only submitting an application needs a key; reading does not | 12 hours | Field was empty for every internship seen. A date or "rolling" stated in the text is used |
| Lever sites: Paytm, Wayground, Meesho, CRED, Hevo Data, Merkle Science, Palantir, Drivetrain, Mactores, Weekday, Paytm Payments | [Postings API](https://github.com/lever/postings-api) | Published postings are documented as publicly viewable | 12 hours | Only when the text states one |
| Ashby boards: Composio, Sarvam AI, Notion, Airbound, Human Archive, Interview Kickstart, Hex | [Job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api) | Documented for reading currently published postings | 12 hours | Only when the text states one |
| Codeforces | [Official API](https://codeforces.com/apiHelp) | Anonymous use allowed, at most one call every two seconds | 12 hours | Start time only |
| confs.tech dataset | [JSON files on GitHub](https://github.com/tech-conferences/conference-data) | MIT licence | 3 days | Talk-proposal dates |

Some employers had no internship open on the day of the check (Razorpay, Meesho, CRED, Hevo Data, Composio, Sarvam AI). They stay because the feed works and roles will appear when they are published.

Fourteen employers were added on 29 December 2026: Rubrik, Cloudflare, Figma, MongoDB, SingleStore, Point72, Drivetrain, Mactores, Weekday, Paytm Payments, Airbound, Human Archive, Interview Kickstart and Hex. The live source check read each of their boards that day with no invalid records.

**Weekday** also recruits for clients it does not name. Those postings are skipped, because a student cannot check who the employer is.

## Turned off

| Source | What happened |
|---|---|
| Enterpret (Greenhouse) | It worked on 22 December. On 29 December the board answered "not found", and the company's careers page linked to Rippling, which this app cannot read. No documented public Rippling job feed was found, only an undocumented one, so it is not used. Enterpret stays listed as turned off. |

If a feed goes away for good, give its entry a `retired` reason instead of deleting it. It is then turned off and the reason is shown on the Sources page.

## Not used, and why

| Candidate | Decision |
|---|---|
| Devpost | Its terms forbid using automated means to access or scrape the site. Not used. |
| Major League Hacking events page | No public API found, and the terms forbid reproducing site content without consent. It was used only to discover events, and each one was then checked on the organizer's own site. |
| Unstop | Its terms page could not be found (two addresses returned "not found") or a documented public API. Without clear permission it stays out. Listings only link to it when an organizer does. |
| HackerEarth | No documented public listing API was found. Not used. |
| Google Student Ambassador program (India) | Only social posts turned up, no official page that could be read. Not listed. |
| GitHub Campus Experts | The application page needs a login. Not listed. |
| Indian Academies' Summer Research Fellowship 2027 | Other sites say it closed on 30 November 2026. That could not be confirmed on the official page. Not listed. |
| ETH Zurich summer fellowship 2027 | The official site lists it as closed on 16 December 2026. Not listed. |

## What can and cannot be automated

- **Automated:** employer internships, coding contests, conferences.
- **Needs a person:** ambassador programs, fellowships, research programs and most hackathons. Their pages have no feed, and wording such as "exceptional second-year students may apply" needs reading.

## Reliability notes from real data

- A **cached** copy of the IIT Madras Road Safety Hackathon page said it closed on 20 December. The **live** page said 26 December. That is why each listing records when its facts were read, and why checks expire.
- Employer feeds almost never state a deadline. If the posting text names one clear full date, or says hiring is rolling, that is shown with the sentence it came from. Otherwise the app says "Deadline not confirmed" and never estimates one.
- If a feed suddenly loses more than 60% of its listings, nothing is closed and an administrator is told.

## Adding a source

1. Read its terms and API documentation. Stop if automated reading is not allowed.
2. For another Greenhouse, Lever or Ashby employer, add one line to [`sources.ts`](../src/ingest/sources.ts).
3. For a new kind of source, write an adapter in `src/ingest/adapters`, add its host to `ALLOWED_HOSTS`, and add a fixture test.
4. Run `npm run sources:check`.
