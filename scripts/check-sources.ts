/**
 * Contacts every configured source once over the live network and reports what its adapter produced.
 * Needs no database. Exits with an error if any source fails.
 */
import './env';
import { ADAPTERS } from '@/ingest/adapters';
import { rejectReason } from '@/ingest/pipeline';
import { SOURCES } from '@/ingest/sources';
import { LiveTransport } from '@/ingest/transport';

const rows: Record<string, unknown>[] = [];
const samples: string[] = [];
let failed = 0;
for (const s of SOURCES.filter((x) => x.retired)) console.log(`Skipped ${s.id}: ${s.retired}`);
for (const source of SOURCES.filter((s) => !s.manual && !s.retired)) {
  const transport = new LiveTransport();
  try {
    const result = await ADAPTERS[source.adapter]!.run(source, transport, new Date());
    const invalid = result.items.filter((i) => rejectReason(i) !== null).length + result.rejected.length;
    if (invalid) failed++;
    rows.push({ source: source.id, result: invalid ? 'INVALID RECORDS' : 'ok', requests: transport.requests, received: result.received, relevant: result.items.length, invalid });
    for (const item of result.items.slice(0, 2)) samples.push(`${source.id}: ${item.title} | ${item.locationText ?? 'no location'} | ${item.officialUrl}`);
  } catch (error) {
    failed++;
    rows.push({ source: source.id, result: `FAILED: ${error instanceof Error ? error.message : error}`, requests: transport.requests, received: 0, relevant: 0, invalid: 0 });
  }
}
console.log(`Checked at ${new Date().toISOString()}`);
console.table(rows);
console.log(samples.join('\n'));
if (failed) process.exitCode = 1;
