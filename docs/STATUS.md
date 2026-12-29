# Status

Version 0.1, last checked on 29 December 2026.

**Verdict: ready to use on your own computer. Not ready for the public** until the "before going public" list is done. It has never been deployed.

## Starting point

The repository held only a one-line README, so there was no code to reuse or protect. Main risks at the start: job sites whose terms forbid automation, employers that do not publish deadlines, and program pages with no feed.

## Fixed on 29 December 2026

Bugs found by reviewing the code and running it on real postings. Each now has a test.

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

## Requirements

| Requirement | State | Evidence |
|---|---|---|
| Runs locally | Done | Setup from the README tested on a clean copy, on Linux, on 22 December |
| Real retrieval from every source in use | Done | [Live source check](https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR/actions/workflows/sources.yml) on 29 December: all 21 active sources read. One closed board is turned off |
| Traceable source for each listing | Done | Source link, method, first seen, last verified and last changed on each page |
| Deadlines, timezones, expiry | Done | Unit and integration tests, including daylight saving and "Anywhere on Earth" |
| Duplicates controlled | Done | Cross-source merge and "do not merge" tests |
| Search, filters, pages | Done | Tested, also without JavaScript |
| Accounts, permissions, private data | Done | Row-level security tests; one student cannot reach another's data |
| Saved, tracker, reminders, calendar | Done | Full journey tested in a browser |
| Admin, moderation, action log | Done | Tested |
| Accessibility | Partly | Automated WCAG 2.2 AA checks pass on every page in both themes, plus keyboard tests. **No test with a real screen reader yet.** |
| Performance | Partly | Four main pages took under 0.1 s from a local server with 159 listings. **No load test.** |
| Security | Partly | Attack-style tests pass and `npm audit` reports 0 known vulnerabilities. **No outside review.** |
| Email and push reminders | Not built | In-app only, on purpose: there are no buttons that do nothing |

## Test results

Run on 29 December 2026. The source check ran on GitHub Actions and the rest in the build workspace. GitHub Actions runs the tests again on each pull request.

| Command | Result |
|---|---|
| `npm run lint` | No errors or warnings |
| `npm run typecheck` | No errors |
| `npm test` | 206 passed |
| `npm run test:integration` | 79 passed, on PostgreSQL 16 |
| `npm run test:e2e` | 40 passed, in Chromium |
| `npm run sources:check` | 21 of 21 active sources read, 0 invalid records |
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
| Internships | 115 |
| Developer events | 21 |
| Hackathons and contests | 9 (and 3 expired) |
| Builder programs | 6 |
| Research | 3 (and 1 expired) |
| Ambassador programs | 1 |

Of the 115 internships, 46 are from one employer and 19 are in India. 145 of the 155 current listings have no confirmed deadline.

## Known problems

- **Coverage is narrow.** Ambassador programs and research depend on hand-reviewed entries, and there are only 20.
- **Requirements are read from text by rules.** They quote the posting, but can miss unusual wording. That is why the verdict for employer listings is never "Eligibility confirmed".
- **"Skills mentioned"** means the posting contains the word, not that the skill is required.
- **Some events are weak matches for students.** The conference dataset is general and stays marked "Needs verification".
- **Registration deadlines for coding contests** are not in the Codeforces API, so only start times are shown.
- **Changing a stage from the tracker list** moves the row to another group, so its confirmation and keyboard focus are lost there. The application's own page keeps both.
- **Merged listings lose their old address.** A bookmark to the removed copy shows "page not found".
- **Enterpret is turned off.** Its jobs moved to Rippling, which has no reader here. On an existing installation, listings read from the old board age into "Due for re-checking".
- **Similar opportunities ignores your profile,** so it can show a role you are ruled out of.

## Before going public

1. Add an email provider for address verification and password resets.
2. Set a hard spending limit and rate limits at the host ([checklist](DEPLOYMENT.md)).
3. Test with a screen reader (VoiceOver on a Mac is enough to start).
4. Try a backup and a restore.

## Next five improvements

Chosen from the gaps above.

1. **More India sources:** find 15 to 20 more Indian employers on Greenhouse, Lever and Ashby. Each is one line of code.
2. **More reviewed programs:** ambassador and research programs first, since they are the thinnest categories.
3. **Email reminders,** which also unlock password resets.
4. **Page-change alerts for reviewed programs,** so a moderator knows which official page changed instead of re-reading all of them.
5. **A larger accuracy sample** from more kinds of employer, marked by a second reader.

Later: browser extension to save a page, shared team trackers for hackathons, more languages.
