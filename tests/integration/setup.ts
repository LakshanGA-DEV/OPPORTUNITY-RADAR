import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/** Rebuilds the test database from the real migrations. Refuses to touch a database not named for tests. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://radar:radar_local_only@127.0.0.1:54329/opportunity_radar_test';
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('The test database name must end in _test');
  const pool = new pg.Pool({ connectionString: url });
  await pool.query('drop schema if exists drizzle cascade; drop schema public cascade; create schema public;');
  await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
  await pool.end();
}
