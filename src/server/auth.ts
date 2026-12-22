import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/db/client';
import * as schema from '@/db/schema';

function create() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET is missing or too short. Run `npm run setup`.');
  return betterAuth({
    appName: 'Opportunity Radar',
    secret,
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    database: drizzleAdapter(db(), { provider: 'pg', schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, rateLimit: schema.rateLimit } }),
    // No email provider is configured, so addresses are not verified and there is no reset email. See docs/DEPLOYMENT.md.
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
    user: {
      deleteUser: { enabled: true },
      // `input: false` stops anyone from sending a role when they sign up or edit their account.
      additionalFields: { role: { type: 'string', required: false, defaultValue: 'student', input: false } },
    },
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true, storage: 'database', window: 60, max: 100,
      customRules: { '/sign-in/email': { window: 60, max: Number(process.env.AUTH_SIGN_IN_MAX ?? 8) }, '/sign-up/email': { window: 3600, max: Number(process.env.AUTH_SIGN_UP_MAX ?? 10) }, '/delete-user': { window: 60, max: 5 } },
    },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof create> | undefined;
/** Created on first use so a build does not need secrets or a database. */
export const auth = () => (instance ??= create());
