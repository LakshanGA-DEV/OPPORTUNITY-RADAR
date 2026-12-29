# Accuracy of the text rules

Measured on 29 December 2026.

Employers publish a posting as free text. Rules in `src/ingest/extract.ts` read six facts from it: education level, graduation years, whether it pays, duration, field of work and country. This page records how often they are right.

## Method

- A check is one fact of one posting. A posting that is itself ambiguous about a fact is left out of that fact.
- **Development set:** 73 distinct postings from 8 employers, read on 22 December. The rules were improved while looking at these. Their answers were marked after the earlier rules' output had been seen, and two answers were corrected when a disagreement showed the mark was wrong. Treat this set as a regression check, not as evidence of accuracy.
- **Held-out set:** 22 postings from Figma, Rubrik and Cloudflare, read on 29 December. These employers played no part in the first round of fixes. Their answers were marked from the posting text before the output of either set of rules on them was looked at.

## Results

| | Development set | Held-out, first run | Held-out, after fixing the misses |
|---|---|---|---|
| Earlier rules | 411 / 433 (94.9%) | 115 / 130 (88.5%) | |
| New rules | 433 / 433 (100%) | 119 / 130 (91.5%) | 130 / 130 (100%) |

Only the middle column says anything about a posting nobody has looked at. The 100% figures show that known mistakes are fixed, not that the rules are perfect.

| Fact (held-out, first run) | Earlier rules | New rules |
|---|---|---|
| Education level | 16 / 21 | 19 / 21 |
| Graduation years | 19 / 22 | 19 / 22 |
| Pay stated | 21 / 22 | 22 / 22 |
| Duration | 21 / 22 | 21 / 22 |
| Field of work | 21 / 21 | 21 / 21 |
| Country | 17 / 22 | 17 / 22 |

## Mistakes that were fixed

- The word "be" was read as a B.E. degree, so a PhD-only role could look open to Bachelor's students.
- "Remote - India" and "US-Remote" lost the country.
- Pay printed on its own line ("$54 to $60 USD" under an hourly-rate heading), "competitive salary" and "paid internship" were missed.
- "After Summer 2027" was read as "in 2027".
- A start date in the same sentence as "graduates" was read as a graduation year.
- Recruiting and marketing roles were filed under the team they serve.

Each pattern has a test with an invented sentence in `tests/unit/accuracy.test.ts`.

## Limits

- One reader marked the answers. Nobody has checked them independently.
- The samples are small and lean towards large technology employers.
- "Skills mentioned" is not measured: it reports words that appear, not requirements.
- The posting texts belong to the employers and are not stored in this repository.
