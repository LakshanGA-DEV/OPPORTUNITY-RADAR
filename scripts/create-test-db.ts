/** Creates the separate database the integration and browser tests use. Safe to run again. */
import './env';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL ?? '');
const name = `${url.pathname.slice(1).replace(/_test$/, '')}_test`;
const client = new pg.Client({ connectionString: url.href });
await client.connect();
const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
if (!rowCount) await client.query(`create database ${pg.escapeIdentifier(name)}`);
await client.end();
console.log(`Test database ready: ${name}`);
