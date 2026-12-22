/** npm run admin:grant -- you@example.com      (add --revoke to undo) */
import './env';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '@/db/client';
import { auditLog, user } from '@/db/schema';

const args = process.argv.slice(2);
const email = args.find((a) => a.includes('@'))?.toLowerCase();
if (!email) {
  console.error('Usage: npm run admin:grant -- you@example.com [--revoke]');
  process.exit(1);
}
const role = args.includes('--revoke') ? 'student' : 'admin';
const [updated] = await db().update(user).set({ role }).where(eq(user.email, email)).returning({ id: user.id });
if (updated) await db().insert(auditLog).values({ action: role === 'admin' ? 'admin.granted' : 'admin.revoked', targetType: 'user', targetId: updated.id, details: { via: 'command line' } });
await closeDb();
console.log(updated ? `Done. The account is now: ${role}.` : 'No account uses that email. Create it in the app first.');
if (!updated) process.exitCode = 1;
