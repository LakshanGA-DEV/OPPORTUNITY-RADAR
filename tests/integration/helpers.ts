import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { user } from '@/db/schema';
import { registerCatalogue, syncSource } from '@/ingest/pipeline';
import { SnapshotTransport } from '@/ingest/transport';
import { FIXTURE_SOURCES, writeFixtures, type FixtureFeeds } from '../fixtures/feeds';

export async function reset() {
  await db().execute(sql`truncate "user", sources, opportunities, categories, submissions, reports, duplicate_candidates, api_rate_limits cascade`);
  await db().execute(sql`alter table audit_log disable trigger audit_log_append_only`);
  await db().execute(sql`delete from audit_log`);
  await db().execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  await registerCatalogue(FIXTURE_SOURCES);
}
export const addUser = async (id: string, role = 'student') => { await db().insert(user).values({ id, name: `Person ${id}`, email: `${id}@fixture.example`, role }); return id; };

export function replay(id: string, now: Date, change?: (f: FixtureFeeds) => void) {
  const dir = mkdtempSync(path.join(tmpdir(), 'radar-int-'));
  writeFixtures(dir, now, change);
  process.env.REGISTRY_DIR = dir;
  return syncSource(id, { trigger: 'cli', transport: new SnapshotTransport(dir), now });
}
/** Feeds describe the same world while the clock moves, so content is written once and replayed later. */
export function world(written: Date) {
  const dir = mkdtempSync(path.join(tmpdir(), 'radar-world-'));
  const write = (change?: (f: FixtureFeeds) => void) => writeFixtures(dir, written, change);
  write();
  process.env.REGISTRY_DIR = dir;
  return { write, sync: (id: string, now: Date) => syncSource(id, { trigger: 'cli', transport: new SnapshotTransport(dir), now }) };
}
