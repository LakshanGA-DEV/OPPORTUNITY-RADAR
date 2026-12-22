import { expect, test, type Page } from '@playwright/test';
import { makeAdmin, query, signUp } from './helpers';

/** Reloads while holding back the page's scripts, as a slow phone connection does. Call the result to let them through. */
async function slowReload(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => { await gate; await route.continue(); });
  await page.reload({ waitUntil: 'commit' });
  return release;
}
async function trackHackathon(page: Page) {
  const email = await signUp(page);
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await page.getByRole('button', { name: 'Track application' }).click();
  await expect(page).toHaveURL(/\/tracker\/[0-9a-f-]{36}$/);
  return email;
}

test('choices made while the page is still loading are not lost', async ({ page }) => {
  await trackHackathon(page);
  const release = await slowReload(page);
  await expect(page.getByRole('button', { name: 'Save reminders' })).toBeVisible();
  setTimeout(release, 1000);
  await page.getByRole('checkbox', { name: 'Idea summary' }).click();
  await page.getByRole('checkbox', { name: /^3 days before/ }).click();
  await page.getByRole('button', { name: 'Save reminders' }).click();
  await expect(page.getByText(/1 reminder set/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Idea summary' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /^3 days before/ })).toBeChecked();
});

test('private notes never reach the address bar, even on an early submit', async ({ page }) => {
  await trackHackathon(page);
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  const release = await slowReload(page);
  await page.getByLabel('Notes').fill('private-note');
  await page.getByLabel('Next step').fill('early');
  await page.getByLabel('Next step').press('Enter');
  await page.waitForTimeout(500);
  release();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  expect(requested.filter((u) => u.includes('private-note'))).toEqual([]);
  await page.reload();
  await expect(page.getByLabel('Notes')).toHaveValue('private-note');
});

test('the reminder confirmation stays on screen, and so does keyboard focus', async ({ page }) => {
  const email = await trackHackathon(page);
  await page.getByRole('checkbox', { name: /^3 days before/ }).check();
  const save = page.getByRole('button', { name: 'Save reminders' });
  await save.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await query(`select 1 from notifications n join "user" u on u.id = n.user_id where u.email = $1`, [email])).length).toBe(1);
  await page.waitForTimeout(1500); // long enough for the page to refresh its data
  await expect(page.getByText(/1 reminder set/)).toBeVisible();
  await expect(save).toBeFocused();
});

test('a stage change is confirmed and keeps keyboard focus', async ({ page }) => {
  await trackHackathon(page);
  const stage = page.getByLabel('Application stage');
  await stage.focus();
  await stage.selectOption('preparing');
  await expect(page.getByRole('listitem').getByText('Moved to Preparing')).toBeVisible(); // the refreshed history
  await expect(page.getByRole('status').getByText('Moved to Preparing.')).toBeVisible();
  await expect(stage).toBeFocused();
});

test('a moderator sees that a correction was saved, with the stored values', async ({ page }) => {
  await makeAdmin(await signUp(page, 'Moderator'));
  const [listing] = await query<{ id: string }>(`select id from opportunities where title = 'Fixture Hack 2027'`);
  await page.goto(`/admin/listings/${listing!.id}`);
  const city = `Fixture City ${Date.now()}`;
  await page.getByLabel('Location', { exact: true }).fill(`  ${city}  `);
  const save = page.getByRole('button', { name: 'Save corrections' });
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Location', { exact: true })).toHaveValue(city); // the refreshed form
  await expect(page.getByText(/^Saved\. Edited fields/)).toBeVisible();
  await expect(save).toBeFocused();
});
