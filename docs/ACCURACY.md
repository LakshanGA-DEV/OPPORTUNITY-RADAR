# Accuracy

Two things are measured here: how well facts are read from posting text, and whether search filters show the right listings.

## Reading posting text

Measured on 29 December 2026.

Employers publish a posting as free text. Rules in `src/ingest/extract.ts` read six facts from it: education level, graduation years, whether it pays, duration, field of work and country. This page records how often they are right.

### Method

- A check is one fact of one posting. A posting that is itself ambiguous about a fact is left out of that fact.
- **Development set:** 73 distinct postings from 8 employers, read on 22 December. The rules were improved while looking at these. Their answers were marked after the earlier rules' output had been seen, and two answers were corrected when a disagreement showed the mark was wrong. Treat this set as a regression check, not as evidence of accuracy.
- **Unseen sets:** postings from employers the rules had not been written against, all read on 29 December. The answers were marked from the posting text before any rule output on them was looked at.

| Unseen set | Postings | Employers |
|---|---|---|
| 1 | 22 | Figma, Rubrik, Cloudflare |
| 2 | 50 | Airbound, Drivetrain, Hex, Human Archive, Interview Kickstart, Mactores, MongoDB, Point72, SingleStore, Weekday |
| 3 | 30 | C3 AI, Kandou AI, Semgrep, Taktile, Zoox (used only for this test, not sources of the app) |

### Results

| Unseen set | Rules before | First run of the improved rules | After fixing the misses |
|---|---|---|---|
| 1 | 115 / 130 (88.5%) | 119 / 130 (91.5%) | 130 / 130 |
| 2 | 259 / 291 (89.0%) | not unseen any more | 290 / 291 |
| 3 | 161 / 174 (92.5%) | 163 / 174 (93.7%) | 174 / 174 |

For set 1, "rules before" means the original rules. For sets 2 and 3 it means the rules after the set 1 fixes.

Set 2 was used to find mistakes, so its only unseen result is the "before" column. Set 3 then tested the improved rules on fresh employers. The gain there was small, two answers.

**Only the first two columns say anything about a posting nobody has looked at.** The last column shows that known mistakes are fixed, not that the rules are perfect. The one remaining miss is a posting that writes its pay as "10k - 20k" with no currency.

First unseen run, by fact:

| Fact | Set 1 | Set 2 | Set 3 |
|---|---|---|---|
| Education level | 19 / 21 | 38 / 47 | 24 / 29 |
| Graduation years | 19 / 22 | 44 / 49 | 30 / 30 |
| Pay stated | 22 / 22 | 46 / 48 | 27 / 28 |
| Duration | 21 / 22 | 46 / 50 | 29 / 29 |
| Field of work | 21 / 21 | 40 / 47 | 23 / 28 |
| Country | 17 / 22 | 45 / 50 | 30 / 30 |

Education level and field of work are the weakest.

### Mistakes that were fixed

- The word "be" was read as a B.E. degree, so a PhD-only role could look open to Bachelor's students.
- "Remote - India" and "US-Remote" lost the country.
- Pay printed on its own line ("$54 to $60 USD" under an hourly-rate heading), "competitive salary" and "paid internship" were missed.
- "After Summer 2027" was read as "in 2027".
- A start date in the same sentence as "graduates" was read as a graduation year.
- Recruiting and marketing roles were filed under the team they serve.

- Lists of cities ("London, Paris, Hong Kong") kept only one country.
- Plural or indirect wording for degrees ("Master's and PhD candidates") was missed.
- A degree "expected between" two dates was not read as a graduation date.
- A housing or commuting stipend, and unpaid leave, were read as the pay for the role.
- Finance, hardware and operations roles were filed under the wrong field or under "other".

Each pattern has a test with an invented sentence in `tests/unit/accuracy.test.ts` or `tests/unit/second-pass.test.ts`.

## Search filters

Nine skill filters and five place filters were run on the 214 listings read on 29 December. The right answer was worked out by a separate whole-word check of each listing.

| | Shown results that were right | Right listings that were shown |
|---|---|---|
| Before | 57.8% | 60.0% |
| Now | 100% | 100% |

Two examples: the place "US" showed 48 listings and only 14 were right, because "us" is also inside "Australia" and "business". It now shows the 88 right ones. The skill "ML" found none of the 26 machine learning listings, and now finds all of them.

This shows that filters follow the listing's stored facts exactly. It does not show that those facts were read correctly, which is the section above.

## Duplicates

Of 9 pairs waiting for review, 7 were clearly different roles at the same employer. Pairs from one employer are now flagged only when the titles are the same, which left 4 pairs on a larger set of listings.

## Limits

- One reader marked all the answers, the same person who wrote the rules. Nobody has checked them independently.
- The samples are small and lean towards large technology employers.
- "Skills mentioned" is not measured: it reports words that appear, not requirements.
- The posting texts belong to the employers and are not stored in this repository.
