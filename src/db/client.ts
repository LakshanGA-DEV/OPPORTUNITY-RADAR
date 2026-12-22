import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | Transaction;

const globalStore = globalThis as unknown as { __radarPool?: pg.Pool };

function pool(): pg.Pool {
  if (!globalStore.__radarPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set. Run `npm run setup`, or copy .env.example to .env.local.');
    globalStore.__radarPool = new pg.Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX ?? 8), idleTimeoutMillis: 30_000, connectionTimeoutMillis: 8_000, statement_timeout: 20_000 });
    // Without a listener an idle-connection drop would crash the process.
    globalStore.__radarPool.on('error', (error) => console.error(JSON.stringify({ level: 'error', msg: 'database.idle_client', error: error.message })));
  }
  return globalStore.__radarPool;
}

let instance: Database | undefined;
/** Connects on first use, so `next build` does not need a database. */
export function db(): Database {
  instance ??= drizzle(pool(), { schema });
  return instance;
}

export async function closeDb() {
  await globalStore.__radarPool?.end();
  globalStore.__radarPool = undefined;
  instance = undefined;
}

/**
 * Runs queries as one student. The transaction drops to the unprivileged `radar_student` role and
 * sets `app.user_id`, so PostgreSQL's row-level security hides everyone else's rows even if a query
 * forgets its WHERE clause.
 */
export async function withUser<T>(userId: string, run: (tx: Transaction) => Promise<T>): Promise<T> {
  if (!userId) throw new Error('withUser needs a user id');
  return db().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    await tx.execute(sql`set local role radar_student`);
    return run(tx);
  });
}
