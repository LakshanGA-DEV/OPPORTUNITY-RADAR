import './env';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { closeDb, db } from '@/db/client';

await migrate(db(), { migrationsFolder: './drizzle' });
await closeDb();
console.log('Database schema is up to date.');
