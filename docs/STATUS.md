# Status

Version 0.1, last checked on 29 December 2026.

**Verdict: ready to use on your own computer. Not ready for the public** until the "before going public" list is done. It has never been deployed.

## Starting point

The repository held only a one-line README, so there was no code to reuse or protect. Main risks at the start: job sites whose terms forbid automation, employers that do not publish deadlines, and program pages with no feed.

## Fixed on 29 December 2026

Bugs found by reviewing the code and running it on real postings, in two passes. Each now has a test.

### First pass

| Bug | Effect |
|---|---|
| A moved deadline did not move its reminders | Reminders fired on the old date |
| The word "be" was read as a B.E. degree | A PhD-only role could look open to undergraduates |
| "Remote - India" lost its country | Missing from India filters |
| From November, only next year's conference list was read | The current year's remaining events disappeared |
| A posting with a broken link was treated as removed | The listing was closed |
| Approved suggestions had no search words | Not found by type |
| A search after browsing kept the old sort | Best match was not used |
| "The deadline is too close" was shown when no reminder times were chosen | Wrong explanation |
| A new checklist item could appear in the middle after a removal | Wrong order |

Smaller fixes cover pay written on its own line, "Meta" matching "Metabase", "US" matching "Australia", "ML" not matching "Machine learning", and past-dated or repeated suggestions. Accuracy of the text rules is measured in [ACCURACY.md](ACCURACY.md).

Added the same day: removable filter chips, a filter for what your profile rules out, ineligible roles last in searches, your skills marked on each posting, similar listings, a "Needs your attention" list, a spreadsheet download, an Add to Google Calendar link, a calendar month with every dated listing, and three more employers.

### Second pass

| Bug | Effect |
|---|---|
| Reminders stopped by a passed deadline, a closed listing or a setting never came back | A student who relied on them got nothing after an extension |
| Changing timezone did not move 9 am reminders | Reminders arrived at the wrong hour |
| Skill and place filters matched parts of words | "Java" showed JavaScript, "US" showed Australia |
| A sync overwrote the address and search words of an administrator's correction | The listing could not be found by its corrected title |
| A merged listing's old address showed "page not found" | Broken bookmarks |
| Facts gained in a merge were not searchable | Missing results |
| Changing a stage from the tracker list lost its confirmation and keyboard focus | Unclear whether it had saved |
| Similar opportunities ignored the profile | Showed roles you are ruled out of |
| "Remote Sensing" and "Hybrid Cloud" were read as ways of working | Wrong tags |
| A housing stipend was read as pay | A role looked paid without evidence |
| Different roles at one employer were flagged as duplicates | 7 of 9 pairs in the review queue were noise |

Added: saved searches with a count of new listings, typing-mistake help, words like "remote" and "paid" understood in a search, deadlines stated in posting text, and 11 more employers. No feature was removed and no colour, font or theme file was changed.

## Requirements

| Requirement | State | Evidence |
|---|---|---|
| Runs locally | Done | Setup from the README tested on a clean copy, on Linux, on 22 December |
| Real retrieval from every source in use | Done | [Live source check](https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR/actions/workflows/sources.yml) on 29 December: all 32 active sources read. One closed board is turned off |
| Traceable source for each listing | Done | Source link, method, first seen, last verified and last changed on each page |
| Deadlines, timezones, expiry | Done | Unit and integration tests, including daylight saving and "Anywhere on Earth" |
| Duplicates controlled | Done | Cross-source merge and "do not merge" tests |
| Search, filters, pages | Done | Tested, also without JavaScript |
| Accounts, permissions, private data | Done | Row-level security tests; one student cannot reach another's data |
| Saved listings and searches, tracker, reminders, calendar | Done | Full journey tested in a browser |
| Admin, moderation, action log | Done | Tested |
| Accessibility | Partly | Automated WCAG 2.2 AA checks pass on every page in both themes, plus keyboard tests. **No test with a real screen reader yet.** |
| Performance | Partly | Four main pages took under 0.05 s from a local server with 214 listings. **No load test.** |
| Security | Partly | Attack-style tests pass and `npm audit` reports 0 known vulnerabilities. **No outside review.** |
| Email and push reminders | Not built | In-app only, on purpose: there are no buttons that do nothing |

## Test results

Run on 29 December 2026. Upgrading a database made by the previous version was also tried: its saved listings were kept, and syncing twice added no duplicates. The source check ran on GitHub Actions and the rest in the build workspace. GitHub Actions runs the tests again on each pull request.

| Command | Result |
|---|---|
| `npm run lint` | No errors or warnings |
| `npm run typecheck` | No errors |
| `npm test` | 309 passed |
| `npm run test:integration` | 117 passed, on PostgreSQL 16 |
| `npm run test:e2e` | 46 passed, in Chromium |
| `npm run sources:check` | 32 of 32 active sources read, 0 invalid records |
| `npm audit` | 0 vulnerabilities |

For the first version, the code was also broken on purpose in six places (student isolation, the mass-disappearance guard, eligibility, the timezone rule, locked corrections, closed-listing reminders). The tests failed every time, as they should.

### A failure worth recording

The first run on `main` failed one browser test that had passed on the branch. Repeating it on a deliberately slowed machine led to three real defects, all fixed and covered by `tests/e2e/responsive-controls.spec.ts`:

1. **Early clicks were lost, and private notes could reach the address bar.** Buttons looked usable before the page's scripts had loaded. Pressing Enter in that gap made the browser submit the form itself, with the notes in the URL. Buttons that need scripts now stay disabled until the page is ready.
2. **Confirmations vanished.** "1 reminder set" was erased when the page refreshed its data. This is what failed the test. Stage changes and admin corrections had the same problem.
3. **Keyboard focus was lost after saving.** Busy buttons now ignore clicks but keep focus.

After the fix, the failing test passed 8 times out of 8 with the processor overloaded.

**Not tested:** macOS and Windows, Safari and Firefox, the Docker Compose file, and any hosted deployment.

## What the data read on 29 December holds

| Type | Current listings |
|---|---|
| Internships | 170 |
| Developer events | 21 |
| Hackathons and contests | 9 (and 3 expired) |
| Builder programs | 6 |
| Research | 3 (and 1 expired) |
| Ambassador programs | 1 |

Of the 170 internships, 46 are from one employer and 40 are in India. 191 of the 210 current listings have no confirmed deadline.

Paytm Payments was read through its internship filter for these figures, which gave 7 roles. The live check of the full feed found 8.

## Known problems

- **Coverage is narrow.** Ambassador programs and research depend on hand-reviewed entries, and there are only 20.
- **Requirements are read from text by rules.** They quote the posting, but can miss unusual wording. That is why the verdict for employer listings is never "Eligibility confirmed".
- **"Skills mentioned"** means the posting contains the word, not that the skill is required.
- **Some events are weak matches for students.** The conference dataset is general and stays marked "Needs verification".
- **Registration deadlines for coding contests** are not in the Codeforces API, so only start times are shown.
- **About 1 fact in 10 can be wrong** on an employer the rules have not seen. See [ACCURACY.md](ACCURACY.md).
- **Typing-mistake help** only knows words that appear in current listings, and corrects towards those.
- **"New" in a saved search** means added to this app since you last looked, not newly published by the employer.
- **Addresses lost in merges made before this version** cannot be recovered. Merges from now on keep them.
- **Enterpret is turned off.** Its jobs moved to Rippling, which has no reader here. On an existing installation, listings read from the old board age into "Due for re-checking".

## Before going public

1. Add an email provider for address verification and password resets.
2. Set a hard spending limit and rate limits at the host ([checklist](DEPLOYMENT.md)).
3. Test with a screen reader (VoiceOver on a Mac is enough to start).
4. Try a backup and a restore.

## Next five improvements

Chosen from the gaps above.

1. **More reviewed programs:** ambassador and research programs first, since they are the thinnest categories.
2. **Email reminders,** which also unlock password resets.
3. **More India sources.** Each Greenhouse, Lever or Ashby employer is one line of code.
4. **Page-change alerts for reviewed programs,** so a moderator knows which official page changed instead of re-reading all of them.
5. **A second reader** for the accuracy answers, and postings from smaller employers.

Later: browser extension to save a page, shared team trackers for hackathons, more languages.
