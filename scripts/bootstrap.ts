import './env';
import { closeDb } from '@/db/client';
import { registerCatalogue } from '@/ingest/pipeline';
import { SOURCES } from '@/ingest/sources';

await registerCatalogue();
await closeDb();
console.log(`Registered ${SOURCES.length} sources.`);
