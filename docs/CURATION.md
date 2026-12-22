# Reviewing programs by hand

`data/curated/programs.json` holds programs that have no feed. Each entry is a promise that someone read the organizer's page.

## Rules

1. Read the **live official page**, not a cached copy, a news post or an aggregator.
2. Write down only what the page says. If it does not say, leave the field out. The app then shows "Not specified" or "Deadline not confirmed".
3. `deadline.time` needs a published time **and** `timezone`. If only a date is published, give only the date.
4. `state` is `open` only if the page shows it accepting applications. Use `not_yet_open` when it announces a later opening, and `unconfirmed` otherwise.
5. `fee.status: "free"` needs the organizer's own words in `fee.details`. Prizes and freebies are not "free entry".
6. `eligibility.complete: true` only when **every** published rule fits the structured fields. That is the only way the app can say "Eligibility confirmed".
7. Set `checkedAt` to the moment you read the page, in UTC. Never move it forward without reading the page again.

Entries go stale after 14 days and are then shown as "Due for re-checking". To renew one, re-read the page, fix what changed and update `checkedAt`.

```bash
npm test                               # validates every entry
npm run sync -- reviewed-programs      # loads the changes
```

Administrators can also correct a single listing in the app. Those fields are then locked and no longer follow the source.
