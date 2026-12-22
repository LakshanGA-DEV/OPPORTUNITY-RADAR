import { expect, type APIRequestContext, type Page } from '@playwright/test';
import pg from 'pg';
import { baseURL } from '../../playwright.config';

export const PASSWORD = 'correct horse battery';
let n = 0;
export const newEmail = () => `person${Date.now()}${n++}@fixture.example`;

export async function signUp(page: Page, name = 'Asha Kumar') {
  const email = newEmail();
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  return email;
}
export async function apiAccount(request: APIRequestContext) {
  const email = newEmail();
  const r = await request.post('/api/auth/sign-up/email', { data: { name: 'Api Person', email, password: PASSWORD }, headers: { origin: baseURL } });
  expect(r.ok()).toBe(true);
  return email;
}
export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://radar:radar_local_only@127.0.0.1:54329/opportunity_radar_test' });
  await client.connect();
  try { return (await client.query<T>(text, values)).rows; } finally { await client.end(); }
}
export const makeAdmin = (email: string) => query(`update "user" set role = 'admin' where email = $1`, [email]);
