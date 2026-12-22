import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { baseURL } from '../../playwright.config';
import { apiAccount, makeAdmin, newEmail, PASSWORD, query, signUp } from './helpers';

const headers = { origin: baseURL };
const hackId = async () => (await query<{ id: string }>(`select id from opportunities where title = 'Fixture Hack 2027'`))[0]!.id;

test('private endpoints need a session', async ({ request }) => {
  const id = await hackId();
  for (const [method, url, data] of [['POST', '/api/saved', { opportunityId: id, saved: true }], ['POST', '/api/applications', { opportunityId: id }], ['PUT', '/api/reminders', { opportunityId: id, hours: [24] }], ['GET', '/api/account/export', undefined], ['GET', '/api/calendar/mine', undefined], ['POST', '/api/submissions', {}]] as const) {
    expect((await request.fetch(url, { method, headers, data })).status(), `${method} ${url}`).toBe(401);
  }
});

test('writes from another site are refused', async ({ request }) => {
  await apiAccount(request);
  const data = { opportunityId: await hackId(), saved: true };
  expect((await request.post('/api/saved', { data, headers: { origin: 'https://evil.example' } })).status()).toBe(403);
  expect((await request.post('/api/saved', { data })).status()).toBe(403);
  expect((await request.post('/api/saved', { data, headers })).status()).toBe(200);
});

test('one student cannot reach another’s application', async ({ playwright }) => {
  const [a, b] = await Promise.all([playwright.request.newContext({ baseURL }), playwright.request.newContext({ baseURL })]);
  await apiAccount(a);
  await apiAccount(b);
  const { id } = await (await a.post('/api/applications', { data: { opportunityId: await hackId() }, headers })).json();
  expect((await b.patch(`/api/applications/${id}`, { data: { notes: 'mine now' }, headers })).status()).toBe(404);
  expect((await b.delete(`/api/applications/${id}`, { headers })).status()).toBe(404);
  expect((await b.get(`/tracker/${id}`)).status()).toBe(404);
  expect((await a.get(`/tracker/${id}`)).status()).toBe(200);
  expect(await (await b.get('/api/account/export')).text()).not.toContain(id);
});

test('the admin area does not exist for students', async ({ request }) => {
  const id = await hackId();
  const attempt = async () => [(await request.get('/admin')).status(), (await request.get(`/admin/listings/${id}`)).status(), (await request.post(`/api/admin/listings/${id}`, { data: { action: 'reject', note: 'no reason' }, headers })).status(), (await request.post('/api/admin/sources/fx-registry', { data: { action: 'disable' }, headers })).status()];
  expect((await attempt())[0]).toBe(404);
  const email = await apiAccount(request);
  expect(await attempt()).toEqual([404, 404, 404, 404]);
  await makeAdmin(email);
  expect((await request.get('/admin')).status()).toBe(200);
});

test('nobody can give themselves a role', async ({ request }) => {
  const email = newEmail();
  await request.post('/api/auth/sign-up/email', { data: { name: 'X', email, password: PASSWORD, role: 'admin' }, headers });
  await request.post('/api/auth/sign-in/email', { data: { email, password: PASSWORD }, headers });
  await request.post('/api/auth/update-user', { data: { role: 'admin' }, headers });
  for (const row of await query<{ role: string }>(`select role from "user" where email = $1`, [email])) expect(row.role).toBe('student');
  expect((await request.get('/admin')).status()).toBe(404);
});

test('bad input is rejected with a useful message', async ({ request }) => {
  await apiAccount(request);
  const id = await hackId();
  for (const [url, data, words] of [['/api/saved', { opportunityId: 'x', saved: true }, /opportunityId/], ['/api/saved', { opportunityId: id, saved: true, userId: 'other' }, /nrecognized/], ['/api/submissions', { title: 'Bad link', organization: 'Org', category: 'event', officialUrl: 'javascript:alert(1)', deadlineOn: null, notes: null }, /web address/]] as const) {
    const r = await request.post(url, { data, headers });
    expect(r.status()).toBe(400);
    expect((await r.json()).error).toMatch(words);
  }
  expect((await request.post('/api/saved', { data: 'not json', headers: { ...headers, 'content-type': 'application/json' } })).status()).toBe(400);
  expect((await request.post('/api/applications', { data: { opportunityId: id, status: 'x'.repeat(40_000) }, headers })).status()).toBe(413);
});

test('repeated requests are limited', async ({ request }) => {
  await apiAccount(request);
  const id = await hackId();
  const codes: number[] = [];
  for (let i = 0; i < 12; i++) codes.push((await request.post('/api/reports', { data: { opportunityId: id, reason: 'other', details: null }, headers })).status());
  expect(codes[0]).toBe(200);
  expect(codes).toContain(429);
});

test('the scheduler endpoint needs its secret', async ({ request }) => {
  expect((await request.get('/api/cron/sync')).status()).toBe(401);
  expect((await request.get('/api/cron/sync', { headers: { authorization: 'Bearer wrong' } })).status()).toBe(401);
});

test('pages send protective headers and hold no secrets', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  const response = (await page.goto('/'))!;
  const h = response.headers();
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'(;|$)/);
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-powered-by']).toBeUndefined();
  expect(await response.text()).not.toMatch(/e2e-only|postgres:\/\//);
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});

test('hostile text in a listing is shown as text', async ({ page }) => {
  await query(`update opportunities set description = $1 where title = 'Fixture DevConf India'`, ['<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>']);
  await page.goto('/events');
  await page.getByRole('link', { name: 'Fixture DevConf India' }).click();
  await expect(page.getByText('<img src=x onerror=')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
});

test('signing in never sends someone to another site', async ({ page }) => {
  const email = await signUp(page);
  await page.context().clearCookies();
  await page.goto('/sign-in?next=//evil.example/x');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseURL}/discover`);
});

test('a database outage shows an error page, not a crash', async ({ page }) => {
  const server = spawn('npx', ['next', 'start', '-p', '3101'], { env: { ...process.env, DATABASE_URL: 'postgres://nobody:none@127.0.0.1:1/none', BETTER_AUTH_SECRET: 'e2e-only-secret-that-is-long-enough-000', BETTER_AUTH_URL: 'http://localhost:3101' }, detached: true, stdio: 'ignore' });
  try {
    await expect.poll(async () => fetch('http://localhost:3101/api/health').then((r) => r.status, () => 0), { timeout: 20_000 }).toBe(503);
    await page.goto('http://localhost:3101/opportunities');
    await expect(page.getByRole('heading', { name: 'This page could not load' })).toBeVisible();
    await expect(page.getByText('127.0.0.1')).toHaveCount(0);
    await page.goto('http://localhost:3101/privacy');
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  } finally {
    process.kill(-server.pid!);
  }
});
