/** Creates .env.local with fresh random secrets. Never overwrites an existing file. */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env.local')) {
  console.log('.env.local already exists. Nothing was changed.');
} else {
  const secret = () => randomBytes(32).toString('base64');
  const text = readFileSync('.env.example', 'utf8').replace(/^BETTER_AUTH_SECRET=$/m, `BETTER_AUTH_SECRET=${secret()}`).replace(/^CRON_SECRET=$/m, `CRON_SECRET=${secret()}`);
  writeFileSync('.env.local', text, { mode: 0o600 });
  console.log('Created .env.local with new secrets. It is ignored by git.');
}
console.log('\nNext:\n  1. npm run db:start       (keep it running in its own terminal)\n  2. npm run db:migrate && npm run db:bootstrap && npm run sync -- --all\n  3. npm run dev            then open http://localhost:3000');
