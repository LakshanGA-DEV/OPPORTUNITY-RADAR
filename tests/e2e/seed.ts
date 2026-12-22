import path from 'node:path';
import { registerCatalogue, syncSource } from '@/ingest/pipeline';
import { SnapshotTransport } from '@/ingest/transport';
import { closeDb } from '@/db/client';
import setup from '../integration/setup';
import { FIXTURE_SOURCES, writeFixtures } from '../fixtures/feeds';

const now = new Date();
const dir = path.resolve('.data/e2e');
process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;
await setup();
writeFixtures(dir, now);
process.env.REGISTRY_DIR = dir;
await registerCatalogue(FIXTURE_SOURCES);
for (const s of FIXTURE_SOURCES.filter((x) => !x.manual)) await syncSource(s.id, { trigger: 'cli', transport: new SnapshotTransport(dir), now });
await closeDb();
