# Status

Version 0.1, checked on 22 December 2026.

**Verdict: ready to use on your own computer. Not ready for the public** until the "before going public" list is done. It has never been deployed.

## Starting point

The repository held only a one-line README, so there was no code to reuse or protect. Main risks at the start: job sites whose terms forbid automation, employers that do not publish deadlines, and program pages with no feed.

## Requirements

| Requirement | State | Evidence |
|---|---|---|
| Runs locally | Done | Setup from the README tested on a clean copy, on Linux |
| Real retrieval from every source in use | Done | [Live source check](https://github.com/LakshanGA-DEV/OPPORTUNITY-RADAR/actions/workflows/sources.yml): 19 of 19 answered |
| Traceable source for each listing | Done | Source link, method, first seen, last verified and last changed on each page |
| Deadlines, timezones, expiry | Done | Unit and integration tests, including daylight saving and "Anywhere on Earth" |
| Duplicates controlled | Done | Cross-source merge and "do not merge" tests |
| Search, filters, pages | Done | Tested, also without JavaScript |
| Accounts, permissions, private data | Done | Row-level security tests; one student cannot reach another's data |
| Saved, tracker, reminders, calendar | Done | Full journey tested in a browser |
| Admin, moderation, action log | Done | Tested |
| Accessibility | Partly | Automated WCAG 2.2 AA checks pass on every page in both themes, plus keyboard tests. **No test with a real screen reader yet.** |
| Performance | Partly | Pages took under 0.1 s from a local server with 140 listings. **No load test.** |
| Security | Partly | Attack-style tests pass and `npm audit` reports 0 known vulnerabilities. **No outside review.** |
| Email and push reminders | Not built | In-app only, on purpose: there are no buttons that do nothing |

## Test results

Run on GitHub Actions and in the build workspace on 22 December 2026.

| Command | Result |
|---|---|
| `npm run lint` | No errors or warnings |
| `npm run typecheck` | No errors |
| `npm test` | 144 passed |
| `npm run test:integration` | 57 passed, on PostgreSQL 16 |
| `npm run test:e2e` | 33 passed, in Chromium |
| `npm run sources:check` | 19 of 19 sources read, 0 invalid records, 140 listings |
| `npm audit` | 0 vulnerabilities |

The code was also broken on purpose in six places (student isolation, the mass-disappearance guard, eligibility, the timezone rule, locked corrections, closed-listing reminders). The tests failed every time, as they should.

### A failure worth recording

The first run on `main` failed one browser test that had passed on the branch. Repeating it on a deliberately slowed machine led to three real defects, all fixed and covered by `tests/e2e/responsive-controls.spec.ts`:

1. **Early clicks were lost, and private notes could reach the address bar.** Buttons looked usable before the page's scripts had loaded. Pressing Enter in that gap made the browser submit the form itself, with the notes in the URL. Buttons that need scripts now stay disabled until the page is ready.
2. **Confirmations vanished.** "1 reminder set" was erased when the page refreshed its data. This is what failed the test. Stage changes and admin corrections had the same problem.
3. **Keyboard focus was lost after saving.** Busy buttons now ignore clicks but keep focus.

After the fix, the failing test passed 8 times out of 8 with the processor overloaded.

**Not tested:** macOS and Windows, Safari and Firefox, the Docker Compose file, and any hosted deployment.

## What the first sync found

| Type | Current listings |
|---|---|
| Internships | 94 |
| Developer events | 21 |
| Hackathons and contests | 14 |
| Builder programs | 6 |
| Research | 3 (and 1 expired) |
| Ambassador programs | 1 |

Of the 94 internships, 46 are from one employer, and most are in the United States. 17 are in India.

## Known problems

- **Coverage is narrow.** Ambassador programs and research depend on hand-reviewed entries, and there are only 20.
- **Requirements are read from text by rules.** They quote the posting, but can miss unusual wording. That is why the verdict for employer listings is never "Eligibility confirmed".
- **"Skills mentioned"** means the posting contains the word, not that the skill is required.
- **Some events are weak matches for students.** The conference dataset is general and stays marked "Needs verification".
- **Registration deadlines for coding contests** are not in the Codeforces API, so only start times are shown.
- **Changing a stage from the tracker list** moves the row to another group, so its confirmation and keyboard focus are lost there. The application's own page keeps both.
- **Merged listings lose their old address.** A bookmark to the removed copy shows "page not found".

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
5. **Measure the text rules:** label 100 real postings by hand and report how often graduation year, degree and pay are read correctly.

Later: browser extension to save a page, shared team trackers for hackathons, more languages.
