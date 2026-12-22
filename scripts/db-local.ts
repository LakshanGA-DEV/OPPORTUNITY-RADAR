/**
 * Runs a real PostgreSQL server from npm, with its data in .data/postgres. No Docker needed.
 * Leave it running in its own terminal. For local development only.
 */
import './env';
import { existsSync } from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const url = new URL(process.env.DATABASE_URL ?? '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
  console.error(`DATABASE_URL points at ${url.hostname}. This command only starts a database on this computer.`);
  process.exit(1);
}
const databaseDir = path.resolve('.data/postgres');
const name = url.pathname.slice(1);
const server = new EmbeddedPostgres({
  databaseDir, port: Number(url.port || 5432), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), persistent: true,
  authMethod: 'scram-sha-256', initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
  onLog: () => {}, onError: (m) => console.error(String(m)),
});

if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) {
  console.log('Creating the local database (first run only)…');
  await server.initialise();
}
await server.start();
const client = server.getPgClient();
await client.connect();
const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
await client.end();
if (!rowCount) await server.createDatabase(name);
console.log(`PostgreSQL is running on ${url.host}, database "${name}". Press Ctrl+C to stop it.`);

const stop = async () => {
  await server.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
