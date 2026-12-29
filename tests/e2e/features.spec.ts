import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { query, signUp } from './helpers';

async function fillProfile(page: Page, skills = 'Python') {
  await page.getByLabel('Level').selectOption('bachelors');
  await page.getByLabel('Course length in years').fill('4');
  await page.getByLabel('Year you will graduate').fill('2029');
  await page.getByLabel('Skills', { exact: true }).fill(skills);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
}
const results = (page: Page) => page.getByRole('region', { name: /result|No matches/ });

test('each active filter can be removed on its own', async ({ page }) => {
  await page.goto('/opportunities?region=india&mode=remote&sort=deadline');
  const chips = page.getByRole('list', { name: 'Active filters' });
  await expect(chips.getByRole('link')).toHaveCount(3); // two filters and "Remove all"
  await chips.getByRole('link', { name: 'Remove filter Remote' }).click();
  await expect(page).toHaveURL(/\/opportunities\?region=india&sort=deadline$/);
  await expect(chips.getByRole('link', { name: 'Remove filter In India' })).toBeVisible();
});

test('searching after browsing still ranks by best match', async ({ page }) => {
  await page.goto('/opportunities');
  await expect(page.getByLabel('Sort by')).toHaveValue('');
  await page.getByRole('searchbox').fill('Fixture Hack');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/q=Fixture\+Hack/);
  await expect(page.getByLabel('Sort by').locator('option:checked')).toHaveText('Automatic: best match');
});

test('a student can hide what their profile rules out', async ({ page }) => {
  await page.goto('/research');
  await expect(page.getByRole('checkbox', { name: 'Hide ones my profile rules out' })).toHaveCount(0);
  await signUp(page);
  await fillProfile(page);
  await page.goto('/research');
  await expect(results(page).getByRole('heading', { name: 'Fixture Summer Research' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Hide ones my profile rules out' }).check();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/eligible=1/);
  await expect(page.getByRole('heading', { name: 'Fixture Summer Research' })).toHaveCount(0);
});

test('a listing shows which skills are yours, similar listings and a Google Calendar link', async ({ page }) => {
  await signUp(page);
  await fillProfile(page);
  await page.goto('/internships');
  await page.getByRole('link', { name: 'Machine Learning Intern' }).click();
  await expect(page.getByText(/of \d+ (is|are) in your profile/)).toBeVisible();
  await expect(page.getByText('(in your profile)')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Similar opportunities' }).getByRole('heading', { level: 3 }).first()).toBeVisible();
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await expect(page.getByRole('link', { name: /^Add to Google Calendar/ })).toHaveAttribute('href', /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
});

test('the tracker flags what is due and downloads a spreadsheet', async ({ page }) => {
  await signUp(page);
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await page.getByRole('button', { name: 'Track application' }).click();
  await expect(page).toHaveURL(/\/tracker\/.{36}/);
  await page.getByLabel('Next step').fill('Draft the idea');
  await page.getByLabel('Do it by').fill(new Date().toISOString().slice(0, 10));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.goto('/tracker');
  await expect(page.getByRole('region', { name: 'Needs your attention' })).toContainText('Draft the idea');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download spreadsheet (.csv)' }).click()]);
  expect(download.suggestedFilename()).toBe('opportunity-radar-applications.csv');
  expect(await readFile(await download.path(), 'utf8')).toContain('"Fixture Hack 2027","Fixture University"');
});

test('the date you applied survives a later edit to your notes', async ({ page }) => {
  await signUp(page);
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await page.getByRole('button', { name: 'Track application' }).click();
  await expect(page).toHaveURL(/\/tracker\/.{36}/);
  await page.getByLabel('Notes').fill('Started a draft');
  await page.getByLabel('Application stage').selectOption('applied');
  await expect(page.getByLabel('Date you applied')).not.toHaveValue('');
  await page.getByLabel('Notes').fill('Sent it');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Date you applied')).not.toHaveValue('');
  await expect(page.getByLabel('Notes')).toHaveValue('Sent it');
});

test('says why no reminder is offered, and what Discover still needs', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  await page.goto('/discover');
  await expect(page.getByText(/Add your education level, graduation year, course length, skills and fields of interest/)).toBeVisible();
  await query(`update profiles set reminder_hours = '{}' where user_id = (select id from "user" where email = $1)`, [email]);
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await expect(page.getByText(/Choose reminder times in/)).toBeVisible();
});
