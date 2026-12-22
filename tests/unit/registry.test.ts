import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { registryEntry } from '@/ingest/adapters/registry';
import { SOURCES } from '@/ingest/sources';
import { ADAPTERS } from '@/ingest/adapters';

/** Guards the hand-reviewed data that ships with the project. */
const rows = JSON.parse(readFileSync('data/curated/programs.json', 'utf8')) as { id: string }[];

describe('reviewed programs', () => {
  it.each(rows.map((r) => [r.id, r]))('%s is complete and consistent', (_id, row) => {
    const parsed = registryEntry.safeParse(row);
    expect(parsed.error?.issues ?? []).toEqual([]);
    const e = parsed.data!;
    if (e.deadline && e.opens) expect(e.deadline.date >= e.opens.date).toBe(true);
    if (e.event) expect(e.event.end >= e.event.start).toBe(true);
    if (e.fee.status !== 'not_specified') expect(e.fee.details, 'a fee claim needs the organizer’s wording').toBeTruthy();
    expect(new Date(e.checkedAt).getTime(), 'a check cannot be in the future').toBeLessThanOrEqual(Date.now());
  });
  it('uses each id once', () => expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length));
});

describe('source list', () => {
  it('has unique ids, a known adapter and a stated permission', () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) { expect(s.permissionNote.length).toBeGreaterThan(20); if (!s.manual) expect(ADAPTERS[s.adapter], s.id).toBeDefined(); expect(s.syncIntervalMinutes).toBeGreaterThanOrEqual(60); }
  });
});
